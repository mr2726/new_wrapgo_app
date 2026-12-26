const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const source = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const load = (file, mocks) => {
    const code = babel.transformSync(source(file), {
        babelrc: false, configFile: false,
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {module, exports: module.exports, require: (name) => {
        if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
        return mocks[name];
    }});
    return module.exports.default;
};

const setup = (running = false) => {
    const calls = [];
    const state = {trackingStarted: running, location: {coords: {latitude: 40, longitude: 44}}};
    let trackingListener;
    const statuses = {taskManagerAvailable: true, hasForegroundPermission: true, hasNotificationPermission: true, servicesEnabled: true};
    const slots = [];
    let index = 0;
    let tree;
    let component;
    const render = () => { index = 0; tree = component(); };
    const React = {
        Fragment: 'Fragment',
        createElement: (type, props, ...children) => ({type, props, children}),
        useState: (value) => {
            const slot = index++;
            if (!(slot in slots)) slots[slot] = typeof value === 'function' ? value() : value;
            return [slots[slot], (next) => { slots[slot] = typeof next === 'function' ? next(slots[slot]) : next; }];
        },
        useRef: (value) => {
            const slot = index++;
            if (!(slot in slots)) slots[slot] = {current: value};
            return slots[slot];
        },
        useEffect: (callback) => {
            const slot = index++;
            if (!(slot in slots)) {
                slots[slot] = true;
                callback();
            }
        },
    };
    component = load('src/components/screens/LiveTracking.jsx', {
        react: React,
        'react-native': {Platform: {OS: 'android'}, AppState: {addEventListener: () => ({remove() {}})}, StyleSheet: {create: (styles) => styles}},
        '../../i18n/translate': {t: (key) => key},
        '../ui/LocalizedText': {Text: 'Text'},
        '../ui/settingsButton': {SettingsButton: 'SettingsButton'},
        '../../styles/theme': {colors: {}, spacing: {}},
        '../service/location/tracking': {
            getTrackingSnapshot: () => state,
            getLocationTrackingPrerequisites: async () => statuses,
            ensureLocationTrackingStarted: async () => { calls.push('start'); return {ready: true}; },
            requestLocationTrackingPermissions: async () => { calls.push('permissions'); },
            stopLocationTracking: async () => { calls.push('stop'); },
            subscribeToTracking: (listener) => { trackingListener = listener; listener(state); return () => {}; },
        },
    });
    render();
    return {calls, state, tree: () => tree, render, tracking: (running) => {
        state.trackingStarted = running;
        trackingListener({...state});
        render();
    }};
};

test('only one dynamic settings button is shown and coordinates are never rendered', async () => {
    const h = setup();
    const buttons = () => h.tree().children.filter((node) => node.type === 'SettingsButton');
    assert.equal(buttons().length, 1);
    assert.equal(buttons()[0].props.title, 'Start Live Tracking');
    assert.doesNotMatch(JSON.stringify(h.tree()), /Latitude|Longitude|40|44/);
    await buttons()[0].props.onPress();
    assert.deepEqual(h.calls, ['start']);
    h.tracking(true);
    assert.equal(buttons().length, 1);
    assert.equal(buttons()[0].props.title, 'Stop Live Tracking');
    assert.doesNotMatch(JSON.stringify(h.tree()), /Latitude|Longitude|40|44/);
    await buttons()[0].props.onPress();
    assert.deepEqual(h.calls, ['start', 'stop']);
});

test('location controls are mounted in Settings, not Home', () => {
    const home = source('src/Pages/Content/Home.js');
    const settings = source('src/Pages/Content/SettingsScreens/Settings.jsx');
    assert.doesNotMatch(home, /LiveTracking|mapCoordinate|Latitude|Longitude/);
    assert.match(settings, /import LiveTracking from/);
    assert.match(settings, /<LiveTracking\s*\/>/);
});
