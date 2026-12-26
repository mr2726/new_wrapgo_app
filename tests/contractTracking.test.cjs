const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (mocks) => {
    const file = path.join(__dirname, '..', 'src/components/service/location/ContractTracking.jsx');
    const code = babel.transformSync(fs.readFileSync(file, 'utf8'), {
        babelrc: false, configFile: false,
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {module, exports: module.exports, console, setInterval: () => 1, clearInterval() {}, require: (name) => {
        if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
        return mocks[name];
    }});
    return module.exports;
};

const setup = (rows = []) => {
    const slots = [];
    const calls = [];
    const appListeners = new Set();
    let index = 0;
    let driver = {userid: 'user', email: 'driver@example.com', active_contract_id: 7};
    let component;
    let scheduled = false;
    const snapshot = {trackingStarted: false, stoppedByUser: false};
    const trackingListeners = new Set();
    let status = {taskManagerAvailable: true, trackingStarted: false, hasForegroundPermission: true, hasNotificationPermission: true, servicesEnabled: true};
    let contracts = rows;
    const render = () => { index = 0; component(); };
    const schedule = () => {
        if (scheduled) return;
        scheduled = true;
        queueMicrotask(() => { scheduled = false; render(); });
    };
    const React = {
        useRef: (value) => {
            const slot = index++;
            if (!(slot in slots)) slots[slot] = {current: value};
            return slots[slot];
        },
        useState: (value) => {
            const slot = index++;
            if (!(slot in slots)) slots[slot] = value;
            return [slots[slot], (next) => {
                if (JSON.stringify(slots[slot]) !== JSON.stringify(next)) {
                    slots[slot] = next;
                    schedule();
                }
            }];
        },
        useEffect: (callback, deps) => {
            const slot = index++;
            const previous = slots[slot];
            if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
                previous?.cleanup?.();
                slots[slot] = {deps};
                queueMicrotask(() => { slots[slot].cleanup = callback(); });
            }
        },
    };
    const api = load({
        react: React,
        'react-native': {Platform: {OS: 'android'}, AppState: {addEventListener: (_, listener) => {
            appListeners.add(listener); return {remove: () => appListeners.delete(listener)};
        }}},
        '../../../state/DriverContext': {useDriver: () => ({driver})},
        '../service': {getSignedContracts: async () => {
            if (contracts instanceof Error) throw contracts;
            return contracts;
        }},
        './tracking': {
            getTrackingSnapshot: () => snapshot,
            getLocationTrackingPrerequisites: async () => status,
            requestLocationTrackingPermissions: async () => { calls.push('permissions'); status = {...status, hasForegroundPermission: true, hasNotificationPermission: true}; },
            ensureLocationTrackingStarted: async () => { calls.push('start'); snapshot.trackingStarted = true; status = {...status, trackingStarted: true}; return {ready: true}; },
            stopLocationTracking: async (options) => { calls.push(['stop', options.manual]); snapshot.trackingStarted = false; status = {...status, trackingStarted: false}; },
            reportTrackingError: (error) => calls.push(error),
            subscribeToTracking: (listener) => {
                trackingListeners.add(listener); listener(snapshot);
                return () => trackingListeners.delete(listener);
            },
        },
    });
    component = api.default;
    render();
    return {
        api, calls, snapshot, render,
        setRows: (rows) => { contracts = rows; },
        setStatus: (next) => { status = {...status, ...next}; },
        foreground: () => [...appListeners].forEach((listener) => listener('active')),
        tracking: (state) => {
            Object.assign(snapshot, state);
            [...trackingListeners].forEach((listener) => listener(snapshot));
        },
    };
};

const flush = () => new Promise((resolve) => setImmediate(resolve));
const active = [{contract_id: 7, status: ' Active '}];

test('only the assigned active signed contract enables auto tracking', () => {
    const {api} = setup();
    const driver = {active_contract_id: 7};
    assert.equal(api.hasActiveTrackingContract(driver, active), true);
    assert.equal(api.hasActiveTrackingContract(driver, [{contract_id: 8, status: 'active'}]), false);
    assert.equal(api.hasActiveTrackingContract(driver, [{contract_id: 7, status: 'under review'}]), false);
    assert.equal(api.hasActiveTrackingContract({}, active), true);
    assert.equal(api.hasActiveTrackingContract(driver, null), false);
});

test('an active contract starts tracking automatically and does not restart after an explicit stop', async () => {
    const h = setup(active);
    await flush(); await flush();
    assert.deepEqual(h.calls, ['start']);
    h.tracking({trackingStarted: false, stoppedByUser: true});
    h.setStatus({trackingStarted: false});
    h.foreground();
    await flush();
    assert.deepEqual(h.calls, ['start']);
});

test('missing permissions are requested once for an active contract; no active contract never starts', async () => {
    const h = setup([]);
    await flush(); await flush();
    assert.deepEqual(h.calls, []);
    h.setRows(active);
    h.foreground();
    await flush(); await flush();
    assert.deepEqual(h.calls, ['start']);
    const missing = setup(active);
    missing.setStatus({hasForegroundPermission: false, hasNotificationPermission: false});
    await flush(); await flush();
    assert.deepEqual(missing.calls, ['permissions', 'start']);
    missing.foreground();
    await flush();
    assert.deepEqual(missing.calls, ['permissions', 'start']);
});

test('tracking stops when an active contract becomes inactive, but a failed lookup does not stop it', async () => {
    const h = setup(active);
    await flush(); await flush();
    assert.deepEqual(h.calls, ['start']);
    h.setRows(new Error('network failure'));
    h.foreground();
    await flush(); await flush();
    assert.deepEqual(h.calls, ['start']);
    h.setRows([{contract_id: 7, status: 'under review'}]);
    h.foreground();
    await flush(); await flush();
    assert.deepEqual(h.calls, ['start', ['stop', false]]);
});
