const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (file, mocks, globals = {}) => {
    const code = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        babelrc: false,
        configFile: false,
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {
        module, exports: module.exports, console: {log() {}, warn() {}, error() {}}, Date,
        ...globals,
        require: (name) => {
            if (name in mocks) return mocks[name];
            const localized = require('./localizationMock.cjs')(name, mocks);
            if (localized) return localized;
            throw new Error(`Unexpected dependency: ${name}`);
        },
    });
    return module.exports;
};
const driverStatus = load('src/utils/driverStatus.js', {});

const renderer = () => {
    const slots = [];
    let index = 0;
    let component;
    let props;
    let tree;
    let active = true;
    let scheduled = false;
    const render = () => { index = 0; tree = component(props); };
    const schedule = () => {
        if (scheduled || !active) return;
        scheduled = true;
        queueMicrotask(() => { scheduled = false; if (active) render(); });
    };
    const memo = (fn, deps) => {
        const slot = index++;
        if (!slots[slot] || deps.some((value, i) => !Object.is(value, slots[slot].deps[i]))) {
            slots[slot] = {deps, value: fn()};
        }
        return slots[slot].value;
    };
    const context = {current: {}, Provider: 'Provider'};
    const React = {
        createContext: () => context,
        useContext: () => context.current,
        createElement: (type, props, ...children) => {
            if (type === 'Provider') context.current = props.value;
            return {type, props: props || {}, children};
        },
        useState: (initial) => {
            const slot = index++;
            if (!(slot in slots)) slots[slot] = initial;
            return [slots[slot], (value) => {
                const next = typeof value === 'function' ? value(slots[slot]) : value;
                if (!Object.is(slots[slot], next)) { slots[slot] = next; schedule(); }
            }];
        },
        useRef: (initial) => {
            const slot = index++;
            if (!(slot in slots)) slots[slot] = {current: initial};
            return slots[slot];
        },
        useMemo: memo,
        useCallback: (fn, deps) => memo(() => fn, deps),
        useEffect: (fn, deps) => {
            const slot = index++;
            const previous = slots[slot];
            if (!previous || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
                if (previous?.cleanup) previous.cleanup();
                slots[slot] = {deps};
                queueMicrotask(() => {
                    if (active) slots[slot].cleanup = fn();
                });
            }
        },
    };
    return {
        React, context,
        mount: (next, nextProps) => { component = next; props = nextProps; render(); },
        unmount: () => { active = false; slots.forEach((s) => s?.cleanup?.()); },
        tree: () => tree,
    };
};

const find = (node, predicate) => {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    for (const child of (Array.isArray(node) ? node : node.children || [])) {
        const found = find(child, predicate);
        if (found) return found;
    }
    return null;
};
const flush = () => new Promise((resolve) => setImmediate(resolve));
const timers = () => {
    let id = 0;
    const pending = new Map();
    const intervals = new Map();
    return {
        setTimeout: (fn, delay) => { pending.set(++id, {fn, delay}); return id; },
        clearTimeout: (key) => pending.delete(key),
        setInterval: (fn, delay) => { intervals.set(++id, {fn, delay}); return id; },
        clearInterval: (key) => intervals.delete(key),
        delays: () => [...pending.values()].map(({delay}) => delay),
        intervalDelays: () => [...intervals.values()].map(({delay}) => delay),
        run: () => {
            const [key, timer] = pending.entries().next().value;
            pending.delete(key);
            timer.fn();
        },
        tick: () => intervals.values().next().value.fn(),
    };
};

const provider = (query) => {
    const ui = renderer();
    const timer = timers();
    const subscriptions = [];
    const removed = [];
    const calls = [];
    const appListeners = new Set();
    const supabase = {
        from: (table) => {
            calls.push(table);
            const builder = {
                select: (fields) => { calls.push(fields); return builder; },
                eq: (field, id) => { calls.push([field, id]); return builder; },
                maybeSingle: () => query(),
            };
            return builder;
        },
        channel: (name) => {
            const channel = {
                name,
                on: (kind, filter, callback) => { channel.filter = filter; channel.callback = callback; return channel; },
                subscribe: () => { subscriptions.push(channel); return channel; },
            };
            return channel;
        },
        removeChannel: (channel) => removed.push(channel),
    };
    const {DriverProvider} = load('src/state/DriverContext.js', {
        react: ui.React, '../components/service/supabase': {supabase},
        'react-native': {AppState: {addEventListener: (_event, listener) => {
            appListeners.add(listener);
            return {remove: () => appListeners.delete(listener)};
        }}},
        '../utils/driverStatus': driverStatus,
    }, timer);
    ui.mount(DriverProvider, {userId: 'driver-1'});
    return {ui, timer, subscriptions, removed, calls, appState: (state) => appListeners.forEach((listener) => listener(state))};
};

const home = (driver, overrides = {}) => {
    const ui = renderer();
    const native = {View: 'View', ScrollView: 'ScrollView', Text: 'Text', Image: 'Image', StyleSheet: {create: (value) => value}};
    const Home = load('src/Pages/Content/Home.js', {
        react: ui.React, 'react-native': native,
        '../../i18n': {useLanguage: () => ({language: 'en'})},
        '@react-native-async-storage/async-storage': {getItem: () => new Promise(() => {})},
        '../../components/service/supabase': {supabase: {auth: {getUser: async () => ({data: {user: {id: 'driver-1'}}, error: null})}}},
        '@expo/vector-icons': {Feather: 'Feather'}, '../../styles/theme': {colors: {}},
        '../../utils/campaign': load('src/utils/campaign.js', {}), '../../utils/weeklyStat': {}, '../../utils/driverStatus': driverStatus,
        '../../utils/useContractVehicle': {useContractVehicle: () => overrides.vehicle || null},
        '../../state/DriverContext': {useDriver: () => driver},
        '../../components/ui/Week': {Week: 'Week'}, '../../components/screens/HowItWorks': 'HowItWorks',
        '../../components/ui/statusBar': {StatusBar_: 'StatusBar'}, '../../components/ui/StatsInfo': {StatsInfo: 'StatsInfo'},
        '../../components/screens/Loading': 'Loading', '../../components/ui/buttons': {Button_: 'Button'},
        '../../components/service/service': {
            getTasks: () => new Promise(() => {}),
            getCampaignById: async () => null,
            getSignedContracts: () => new Promise(() => {}),
        },
        ...overrides,
    }).default;
    return {ui, Home};
};

test('first registration query can miss the row; timed retries find it and remain loading meanwhile', async () => {
    let count = 0;
    const p = provider(async () => ({data: ++count < 3 ? null : {userid: 'driver-1', name: 'Driver'}, error: null}));
    await flush();
    assert.equal(p.ui.context.current.loading, true);
    assert.deepEqual(p.timer.delays(), [1000]);
    p.timer.run();
    await flush();
    assert.equal(p.ui.context.current.loading, true);
    assert.deepEqual(p.timer.delays(), [2000]);
    p.timer.run();
    await flush();
    assert.equal(p.ui.context.current.driver.name, 'Driver');
    assert.equal(p.ui.context.current.loading, false);
    assert.deepEqual(p.timer.delays(), []);
    assert.deepEqual(p.calls, ['drivers', '*', ['userid', 'driver-1'], 'drivers', '*', ['userid', 'driver-1'], 'drivers', '*', ['userid', 'driver-1']]);
});

test('an inserted driver reaches Home through realtime even when the original query returns empty later', async () => {
    let resolve;
    const p = provider(() => new Promise((done) => { resolve = done; }));
    await flush();
    assert.equal(p.subscriptions[0].filter.event, '*');
    assert.equal(p.subscriptions[0].filter.filter, 'userid=eq.driver-1');
    p.subscriptions[0].callback({eventType: 'INSERT', new: {userid: 'another-driver'}});
    assert.equal(p.ui.context.current.driver, null);
    p.subscriptions[0].callback({eventType: 'INSERT', new: {userid: 'driver-1', name: 'Registered'}});
    await flush();
    assert.equal(p.ui.context.current.driver.name, 'Registered');
    assert.equal(p.ui.context.current.loading, false);
    resolve({data: null, error: null});
    await flush();
    assert.equal(p.ui.context.current.driver.name, 'Registered');
    assert.deepEqual(p.timer.delays(), []);
});

test('missing and failed requests stop loading, and manual retry recovers', async () => {
    let attempt = 0;
    const p = provider(async () => ++attempt <= 4 ? {data: null} : {data: {userid: 'driver-1'}});
    await flush();
    for (let i = 0; i < 3; i++) { p.timer.run(); await flush(); }
    assert.equal(p.ui.context.current.loading, false);
    assert.equal(p.ui.context.current.driver, null);
    assert.deepEqual(p.timer.delays(), []);
    await p.ui.context.current.refresh();
    assert.equal(p.ui.context.current.driver.userid, 'driver-1');
    p.ui.unmount();
    assert.equal(p.removed.length, 1);

    const failed = provider(async () => ({error: {message: 'Access denied'}}));
    await flush();
    assert.equal(failed.ui.context.current.loading, false);
    assert.equal(failed.ui.context.current.loadError, 'Access denied');
    assert.deepEqual(failed.timer.delays(), []);
});

test('Home renders as soon as the driver arrives without waiting for optional data', async () => {
    const driver = {driver: {name: 'Driver', status: 'In Progress'}, loading: false, loadError: null};
    const h = home(driver);
    h.ui.mount(h.Home, {});
    await flush();
    assert.equal(find(h.ui.tree(), (node) => node.type === 'ScrollView')?.type, 'ScrollView');
    assert.equal(find(h.ui.tree(), (node) => node.type === 'Loading'), null);
});

test('Home shows loading or retry for the driver and retry invokes the provider', () => {
    let retried = 0;
    const driver = {driver: null, loading: true, loadError: null, refresh: () => { retried++; }};
    const h = home(driver);
    h.ui.mount(h.Home, {});
    assert.equal(h.ui.tree().type, 'Loading');
    driver.loading = false;
    h.ui.mount(h.Home, {});
    assert.equal(find(h.ui.tree(), (node) => node.type === 'Text')?.children[0], 'Your driver profile is not available yet. Please retry.');
    find(h.ui.tree(), (node) => node.type === 'Button').props.onPress();
    assert.equal(retried, 1);
    driver.loadError = 'Access denied';
    h.ui.mount(h.Home, {});
    assert.equal(find(h.ui.tree(), (node) => node.type === 'Text')?.children[0], 'Access denied');
});

test('Home offers sign-in instead of an inert retry when no driver provider exists', () => {
    let signedOut = 0;
    const h = home({driver: null, loading: false, loadError: null, refresh: null});
    h.ui.mount(h.Home, {onSessionExpired: () => signedOut++});
    assert.equal(find(h.ui.tree(), (node) => node.type === 'Button')?.props.title, 'Sign In');
    find(h.ui.tree(), (node) => node.type === 'Button').props.onPress();
    assert.equal(signedOut, 1);
});

test('Home only redirects a confirmed missing session, not a transient auth failure', async () => {
    let redirects = 0;
    const driver = {driver: {name: 'Driver'}, loading: false, loadError: null};
    const auth = (error) => ({supabase: {auth: {getUser: async () => ({data: {user: null}, error})}}});
    const h = home(driver, {'../../components/service/supabase': auth({name: 'AuthRetryableFetchError', message: 'offline'})});
    h.ui.mount(h.Home, {onSessionExpired: () => redirects++});
    await flush();
    assert.equal(redirects, 0);
    const missing = home(driver, {'../../components/service/supabase': auth({name: 'AuthSessionMissingError'})});
    missing.ui.mount(missing.Home, {onSessionExpired: () => redirects++});
    await flush();
    assert.equal(redirects, 1);
});

test('an admin approval delivered by Realtime clears verification and stops polling', async () => {
    const p = provider(async () => ({data: {userid: 'driver-1', status: 'In Progress'}}));
    await flush();
    assert.deepEqual(p.timer.intervalDelays(), [15000]);
    p.subscriptions[0].callback({eventType: 'UPDATE', new: {userid: 'driver-1', status: 'Active'}});
    await flush();
    assert.equal(p.ui.context.current.driver.status, 'Active');
    assert.deepEqual(p.timer.intervalDelays(), []);
    p.ui.unmount();
});

test('pending verification is refreshed without hiding existing data when Realtime is unavailable', async () => {
    let status = ' In Progress ';
    const p = provider(async () => ({data: {userid: 'driver-1', status}}));
    await flush();
    assert.deepEqual(p.timer.intervalDelays(), [15000]);
    status = 'Active';
    p.timer.tick();
    assert.equal(p.ui.context.current.driver.status, ' In Progress ');
    assert.equal(p.ui.context.current.loading, false);
    await flush();
    assert.equal(p.ui.context.current.driver.status, 'Active');
    assert.deepEqual(p.timer.intervalDelays(), []);
    p.ui.unmount();
});

test('returning to foreground refreshes an already loaded driver and a background error preserves it', async () => {
    let status = 'Active';
    let error = null;
    const p = provider(async () => ({data: error ? null : {userid: 'driver-1', status}, error}));
    await flush();
    status = 'In Progress';
    p.appState('background');
    assert.equal(p.ui.context.current.driver.status, 'Active');
    p.appState('active');
    await flush();
    assert.equal(p.ui.context.current.driver.status, 'In Progress');
    error = {message: 'Offline'};
    p.timer.tick();
    await flush();
    assert.equal(p.ui.context.current.driver.status, 'In Progress');
    assert.equal(p.ui.context.current.loadError, 'Offline');
    assert.equal(p.ui.context.current.loading, false);
    p.ui.unmount();
});

test('Home shows verification only for pending statuses and removes it as soon as status becomes Active', () => {
    let refreshes = 0;
    const driver = {driver: {status: ' in progress '}, loading: false, loadError: null, refresh: () => refreshes++};
    const h = home(driver);
    h.ui.mount(h.Home, {});
    assert.equal(find(h.ui.tree(), (node) => node.type === 'StatusBar')?.props.title, 'Verification Needed');
    const button = find(h.ui.tree(), (node) => node.type === 'Button' && node.props.title === 'Refresh status');
    button.props.onPress();
    assert.equal(refreshes, 1);
    driver.driver.status = 'In Progress';
    h.ui.mount(h.Home, {});
    assert.equal(find(h.ui.tree(), (node) => node.type === 'StatusBar') !== null, true);
    driver.driver.status = 'Active';
    h.ui.mount(h.Home, {});
    assert.equal(find(h.ui.tree(), (node) => node.type === 'StatusBar'), null);
    assert.equal(find(h.ui.tree(), (node) => node.type === 'Button' && node.props.title === 'Refresh status'), null);
    driver.loading = true;
    h.ui.mount(h.Home, {});
    assert.equal(find(h.ui.tree(), (node) => node.type === 'Loading'), null);
    driver.loading = false;
    driver.loadError = 'Offline';
    h.ui.mount(h.Home, {});
    assert.equal(find(h.ui.tree(), (node) => node.type === 'Text' && node.children[0] === 'Offline') !== null, true);
});

test('a rejection opens the document-only route and never shows the pending notice', () => {
    const driver = {driver: {status: ' Rejected '}, loading: false, loadError: null};
    const h = home(driver);
    let destination;
    h.ui.mount(h.Home, {setLocalPage: (page) => { destination = page; }});
    const notification = find(h.ui.tree(), (node) => node.type === 'StatusBar');
    assert.equal(notification.props.title, 'Verification Rejected');
    assert.equal(notification.props.actionIcon, 'chevron-right');
    assert.match(notification.props.description, /retake/);
    notification.props.onPress();
    assert.equal(destination, 'verification-documents');
    assert.equal(find(h.ui.tree(), (node) => node.type === 'Button' && node.props.title === 'Refresh status'), null);
    assert.equal(find(h.ui.tree(), (node) => node.type === 'Text' && String(node.children[0]).includes("don't have a contract")), null);
});

test('applying a resubmission immediately changes Rejected to In Progress without a second fetch', async () => {
    const p = provider(async () => ({data: {userid: 'driver-1', status: 'Rejected'}}));
    await flush();
    assert.deepEqual(p.timer.intervalDelays(), []);
    p.ui.context.current.apply({userid: 'driver-1', status: 'In Progress'});
    await flush();
    assert.equal(p.ui.context.current.driver.status, 'In Progress');
    assert.deepEqual(p.timer.intervalDelays(), [15000]);
    assert.equal(p.calls.length, 3);
    p.ui.unmount();
});

test('only the canonical Rejected status shows the rejection notice', () => {
    assert.equal(driverStatus.DRIVER_STATUS.REJECTED, 'Rejected');
    assert.equal(driverStatus.isDriverVerificationRejected('Rejected'), true);
    assert.equal(driverStatus.isDriverVerificationRejected(' Rejected '), true);
    assert.equal(driverStatus.isDriverVerificationRejected('Active'), false);
    assert.equal(driverStatus.isDriverVerificationRejected('In Progress'), false);
});

test('the deployment migration enables owner-filtered driver events', () => {
    const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261222_enable_driver_realtime.sql'), 'utf8');
    assert.match(sql, /alter table public\.drivers replica identity full/i);
    assert.match(sql, /alter publication supabase_realtime add table public\.drivers/i);
    assert.match(sql, /pg_publication_tables/i);
});

test('Home Contract Task uses the driver wrap date rather than the campaign date', async () => {
    const driver = {driver: {email: 'driver', active_contract_id: 7}, loading: false, loadError: null};
    const vehicle = {wraped: true, wraped_at: '2026-10-03T12:00:00Z'};
    const h = home(driver, {
        vehicle,
        '../../components/service/service': {
            getTasks: async () => [], getCampaignById: async () => ({id: 7, duration: '2w', created_at: '2026-01-01'}),
            getSignedContracts: async () => [{contract_id: 7, status: 'active', signed_at: '2026-02-01'}],
        },
    });
    h.ui.mount(h.Home, {});
    await flush();
    const task = find(h.ui.tree(), (node) => node.type === 'StatsInfo' && node.props.title === 'Contract Task');
    assert.equal(task.props.description, '03 Oct 2026 - 17 Oct 2026');
    vehicle.wraped = false;
    h.ui.mount(h.Home, {});
    assert.match(find(h.ui.tree(), (node) => node.type === 'StatsInfo' && node.props.title === 'Contract Task').props.description, /start date not recorded yet/);
});

test('bonus task titles use the selected database translation and preserve fallbacks and progress', async () => {
    let language = 'ru';
    let taskLoads = 0;
    const tasks = [
        {id: 1, task_name: 'Distance Task', task_name_ru: 'Дистанционное задание', task_name_hy: 'Հեռավորության առաջադրանք', task_target: 200, task_value_column_name: 'current_week_distance'},
        {id: 2, task_name: 'Hours Task', task_name_ru: '   ', task_name_hy: 'Ժամերի առաջադրանք', task_target: 25, task_value_column_name: 'current_week_hourse'},
        {id: 3, task_name: 'Fallback Task', task_name_ru: null, task_name_hy: '', task_target: 10, task_value_column_name: 'current_week_distance'},
    ];
    const driver = {driver: {email: 'driver', active_contract_id: 7, current_week_distance: 50, current_week_hourse: 5}, loading: false, loadError: null};
    const h = home(driver, {
        '../../i18n': {useLanguage: () => ({language})},
        '../../components/service/service': {
            getTasks: async () => { taskLoads++; return tasks; },
            getCampaignById: async () => null,
            getSignedContracts: async () => [{contract_id: 7, status: 'active'}],
        },
    });
    h.ui.mount(h.Home, {});
    await flush();
    const stats = () => find(h.ui.tree(), (node) => node.type === 'StatsInfo' && node.props.title === 'Дистанционное задание')
        || find(h.ui.tree(), (node) => node.type === 'StatsInfo' && node.props.title === 'Հեռավորության առաջադրանք')
        || find(h.ui.tree(), (node) => node.type === 'StatsInfo' && node.props.title === 'Distance Task');
    const byTitle = (title) => find(h.ui.tree(), (node) => node.type === 'StatsInfo' && node.props.title === title);
    assert.equal(stats().props.title, 'Дистанционное задание');
    assert.equal(stats().props.value, 25);
    assert.equal(stats().props.description, '50.0 km / 200.0 km');
    assert.equal(stats().props.rightText, '25%');
    assert.equal(stats().props.translateTitle, false);
    assert.equal(byTitle('Hours Task').props.translateTitle, false);
    assert.ok(byTitle('Fallback Task'));
    language = 'hy';
    h.ui.mount(h.Home, {});
    assert.equal(stats().props.title, 'Հեռավորության առաջադրանք');
    assert.equal(byTitle('Ժամերի առաջադրանք').props.value, 20);
    assert.ok(byTitle('Fallback Task'));
    language = 'en';
    h.ui.mount(h.Home, {});
    assert.equal(stats().props.title, 'Distance Task');
    assert.ok(byTitle('Hours Task'));
    assert.equal(taskLoads, 1);
});

test('task query requests both localized names and keeps the current task data and ordering', async () => {
    const calls = [];
    const rows = [{id: 1, task_name: 'Distance Task', task_name_ru: 'Дистанционное задание', task_name_hy: 'Հեռավորության առաջադրանք'}];
    const query = {
        select: (columns) => { calls.push(columns); return query; },
        order: async (field, options) => { calls.push([field, options]); return {data: rows, error: null}; },
    };
    const service = load('src/components/service/service.js', {
        './supabase': {supabase: {from: (table) => { calls.push(table); return query; }}},
        '@react-native-async-storage/async-storage': {},
        'expo-location': {}, 'expo-image-manipulator': {},
        './location/weeklyStats': {}, './location/constants': {}, '../../utils/driverStatus': {},
    });
    assert.deepEqual(await service.getTasks(), rows);
    assert.equal(calls[0], 'tasks');
    assert.deepEqual(calls[1].split(', '), ['id', 'created_at', 'task_name', 'task_name_ru', 'task_name_hy', 'task_target', 'task_value_column_name']);
    assert.equal(calls[2][0], 'created_at');
    assert.equal(calls[2][1].ascending, false);
});

test('StatsInfo preserves database titles verbatim when requested and still translates by default', () => {
    const native = {View: 'View', StyleSheet: {create: (value) => value}};
    const translations = {Contract: 'Translated contract', 'Дистанционное задание': 'Should not be translated'};
    const {StatsInfo} = load('src/components/ui/StatsInfo.jsx', {
        react: {createElement: (type, props, ...children) => ({type, props: props || {}, children})},
        'react-native': native,
        '../../styles/theme': {colors: {}, radius: {}, spacing: {}, typography: {}},
        '../../i18n/translate': {t: (key) => translations[key] || key},
    });
    assert.equal(StatsInfo({title: 'Contract'}).children[0].children[0], 'Translated contract');
    assert.equal(StatsInfo({title: 'Дистанционное задание', translateTitle: false}).children[0].children[0], 'Дистанционное задание');
});
