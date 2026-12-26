const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (file, mocks = {}, globals = {}) => {
    const code = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        babelrc: false, configFile: false,
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {
        module, exports: module.exports, Date, Intl, ...globals,
        require: (name) => {
            const localized = require('./localizationMock.cjs')(name, mocks);
            if (localized) return localized;
            if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
            return mocks[name];
        },
    });
    return module.exports;
};
const campaign = load('src/utils/campaign.js');
const React = {
    createElement: (type, props, ...children) => ({type, props: props || {}, children}),
    useMemo: (fn) => fn(),
};
const native = {View: 'View', Text: 'Text', Image: 'Image', StyleSheet: {create: (value) => value}};
const theme = {colors: {}, typography: {}};
const find = (node, predicate) => {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    for (const child of node.children || []) {
        const found = find(child, predicate);
        if (found) return found;
    }
    return null;
};

test('duration is displayed in human-readable units without using a campaign date', () => {
    assert.equal(campaign.contractDuration('3m'), '3 months');
    assert.equal(campaign.contractDuration('1w'), '1 week');
    assert.equal(campaign.contractDuration('14d'), '14 days');
    assert.equal(campaign.contractDuration('2y'), '2 years');
    assert.equal(campaign.contractDuration(null), '-');
    assert.equal(campaign.contractEnd(null, '3m'), null);
});

test('two drivers sharing the same campaign get separate start and end dates', () => {
    const duration = '2w';
    const driverA = {active_contract_id: 7};
    const driverB = {active_contract_id: 7};
    const first = campaign.contractPeriod(duration, driverA, 7, {status: 'active', signed_at: '2026-09-01'}, {wraped: true, wraped_at: '2026-10-03T10:15:00Z'});
    const second = campaign.contractPeriod(duration, driverB, 7, {status: 'active', signed_at: '2026-09-01'}, {wraped: true, wraped_at: '2026-11-12T18:30:00Z'});
    assert.equal(first.start.toISOString(), '2026-10-03T10:15:00.000Z');
    assert.equal(first.end.toISOString(), '2026-10-17T10:15:00.000Z');
    assert.equal(second.start.toISOString(), '2026-11-12T18:30:00.000Z');
    assert.equal(second.end.toISOString(), '2026-11-26T18:30:00.000Z');
});

test('an unwrapped driver or unknown historical date never falls back to campaign or signing date', () => {
    const row = {status: 'active', signed_at: '2026-01-01'};
    assert.equal(campaign.contractStart({active_contract_id: 7}, 7, row, {wraped: false, wraped_at: '2026-02-01'}), null);
    assert.equal(campaign.contractStart({active_contract_id: 7}, 7, row, {wraped: true}), null);
    assert.equal(campaign.contractPeriod('3m', {}, 7, row, {wraped: false}).end, null);
});

test('a contract-specific timestamp is preferred and a previous contract cannot supply a new one', () => {
    const driver = {active_contract_id: 8};
    const vehicle = {wraped: true, wraped_at: '2026-10-10'};
    const own = {status: 'active', wraped_at: '2026-10-12'};
    assert.equal(campaign.contractStart(driver, 8, own, vehicle).toISOString(), '2026-10-12T00:00:00.000Z');
    assert.equal(campaign.contractStart(driver, 9, {status: 'active'}, vehicle), null);
    assert.equal(campaign.contractStart(driver, 8, {status: 'active'}, vehicle).toISOString(), '2026-10-10T00:00:00.000Z');
});

test('Active Contract displays the driver dates and Upcoming displays duration only', () => {
    const {ActiveContract} = load('src/components/ui/ActiveContract.jsx', {
        react: React, 'react-native': native, '../../styles/theme': theme, '../../utils/campaign': campaign,
    });
    const tree = ActiveContract({
        data: {id: 7, duration: '2w', created_at: '2026-01-01'}, status: 'active', contractId: 7,
        userData: {active_contract_id: 7},
        vehicle: {wraped: true, wraped_at: '2026-10-03'},
    });
    const starts = find(tree, (node) => node.type === 'Text' && node.children[0] === 'Contract starts: ');
    assert.ok(String(starts.children[1]).includes('Oct'));
    const ends = find(tree, (node) => node.type === 'Text' && node.children[0] === 'Contract ends: ');
    assert.ok(String(ends.children[1]).includes('17'), JSON.stringify(ends.children));
    const sql = fs.readFileSync(path.join(__dirname, '..', 'src/components/ui/ContractItem.jsx'), 'utf8');
    assert.match(sql, /Contract duration: /);
    assert.match(sql, /contractDuration\(data\?\.duration\)/);
    assert.doesNotMatch(sql, /Contract ends:/);
});

test('database records a wrap transition once and associates it only with the driver contract', () => {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261222_driver_contract_wrap_start.sql'), 'utf8');
    assert.match(sql, /alter table public\.vehicles add column if not exists wraped_at timestamptz/i);
    assert.match(sql, /alter table public\.fleet_signed_contracts add column if not exists wraped_at timestamptz/i);
    assert.match(sql, /changed_to_wrapped := new\.wraped is true and old\.wraped is distinct from new\.wraped/i);
    assert.match(sql, /new\.wraped_at := now\(\)/i);
    assert.match(sql, /coalesce\(wraped_at, new\.wraped_at\)/i);
    assert.match(sql, /contract_id::text = driver_contract_id/i);
    assert.match(sql, /lower\(btrim\(driver_email\)\) = lower\(btrim\(new.signeddriveremail\)\)/i);
    assert.match(sql, /on public\.vehicles/i);
    assert.doesNotMatch(sql, /new\.active_contract_id|new\.email/i);
    assert.doesNotMatch(sql, /signed_at|created_at/i);
});

test('service visits for a shared campaign are explicitly scoped to the signed-in driver', async () => {
    const calls = [];
    const builder = {
        select: (columns, options) => { calls.push(['select', columns, options]); return builder; },
        eq: (column, value) => { calls.push([column, value]); return builder; },
        order: () => builder, limit: () => builder,
        maybeSingle: async () => ({data: {id: 1}, error: null}),
        then: (resolve) => Promise.resolve({count: 1, error: null}).then(resolve),
    };
    const service = load('src/components/service/service.js', {
        './supabase': {supabase: {
            auth: {getUser: async () => ({data: {user: {id: 'driver-1'}}})},
            from: (table) => { calls.push(['from', table]); return builder; },
        }},
        '@react-native-async-storage/async-storage': {}, 'expo-location': {}, 'expo-image-manipulator': {},
        './location/weeklyStats': {}, './location/constants': {}, '../../utils/driverStatus': {},
    });
    assert.equal((await service.getRegisteredServiceVisit({contractId: 7})).id, 1);
    assert.equal(await service.hasRegisteredServiceVisit({contractId: 7}), true);
    assert.equal(calls.filter((call) => call[0] === 'contract_id' && call[1] === 7).length, 2);
    assert.equal(calls.filter((call) => call[0] === 'user_id' && call[1] === 'driver-1').length, 2);
});

test('contract vehicle hook loads only the current driver vehicle and refreshes on foreground', async () => {
    const callbacks = [];
    const calls = [];
    const timers = [];
    let state;
    let effect;
    let removed = false;
    const timerGlobals = {
        setInterval: (fn, delay) => { timers.push({fn, delay}); return 1; },
        clearInterval: () => {},
    };
    const react = {
        useState: (initial) => { if (!state) state = initial; return [state, (value) => { state = value; }]; },
        useEffect: (callback) => { effect = callback; },
    };
    const {useContractVehicle} = load('src/utils/useContractVehicle.js', {
        react, 'react-native': {AppState: {addEventListener: (_type, callback) => {
            callbacks.push(callback);
            return {remove: () => { removed = true; }};
        }}},
        '../components/service/service': {getMyVehicle: async (...args) => { calls.push(args); return {wraped: true, wraped_at: '2026-10-03'}; }},
    }, timerGlobals);
    assert.equal(useContractVehicle({email: 'driver', carid: 'ABC'}), null);
    const cleanup = effect();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(useContractVehicle({email: 'driver', carid: 'ABC'}).wraped, true);
    assert.deepEqual(calls[0], ['driver', 'ABC']);
    assert.equal(timers[0].delay, 15000);
    callbacks[0]('active');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.length, 2);
    cleanup();
    assert.equal(removed, true);
});
