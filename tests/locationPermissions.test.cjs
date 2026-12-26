const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const sourcePath = path.join(__dirname, '..', 'src', 'components', 'service', 'location', 'tracking.js');
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = babel.transformSync(source, {
    babelrc: false,
    configFile: false,
    plugins: ['@babel/plugin-transform-modules-commonjs'],
}).code;

const createTracking = ({foreground, background, platform = 'android', native = null, gps = true, notifications = 'granted', version = 34, persist, trackingStarted = false, onWatch} = {}) => {
    const calls = [];
    const module = {exports: {}};
    const mocks = {
        '@react-native-async-storage/async-storage': {
            setItem: async () => calls.push('record-request'),
        },
        'react-native': {
            Platform: {OS: platform, Version: version},
            PermissionsAndroid: {
                PERMISSIONS: {POST_NOTIFICATIONS: 'notifications'},
                RESULTS: {GRANTED: 'granted', DENIED: 'denied', NEVER_ASK_AGAIN: 'never_ask_again'},
                check: async () => notifications === 'granted',
                request: async () => { calls.push('notifications'); return notifications; },
            },
        },
        'expo-location': {
            Accuracy: {High: 6},
            getForegroundPermissionsAsync: async () => foreground || {granted: false},
            hasServicesEnabledAsync: async () => gps,
            isBackgroundLocationAvailableAsync: async () => true,
            hasStartedLocationUpdatesAsync: async () => trackingStarted,
            startLocationUpdatesAsync: async (...args) => { calls.push(['start-task', ...args]); },
            watchPositionAsync: async (options, listener) => {
                calls.push(['watch', options]);
                onWatch?.(listener);
                return {remove() { calls.push('remove-watch'); }, emit: listener};
            },
            requestForegroundPermissionsAsync: async () => {
                calls.push('foreground');
                return foreground;
            },
            getBackgroundPermissionsAsync: async () => {
                calls.push('get-background');
                return {granted: false};
            },
            requestBackgroundPermissionsAsync: async () => {
                calls.push('background');
                return background;
            },
        },
        'expo-network': {},
        'expo-task-manager': {
            isAvailableAsync: async () => true,
            isTaskRegisteredAsync: async () => { calls.push('registered'); return true; },
            unregisterTaskAsync: async (name) => { calls.push(['unregister', name]); },
        },
        './constants': {LOCATION_PERMISSION_REQUESTED_KEY: 'test', LOCATION_TASK_NAME: 'legacy', LOCATION_TASK_OPTIONS: {timeInterval: 15000}},
        './sync': {flushLocationQueue: async () => { calls.push('flush'); }, persistLocationBatch: async (points) => persist ? persist(points) : true},
        './task': {},
        './native': () => native,
    };
    vm.runInNewContext(compiled, {
        module,
        exports: module.exports,
        require: (name) => {
            const localized = require('./localizationMock.cjs')(name, mocks);
            if (localized) return localized;
            if (!mocks[name]) throw new Error(`Unexpected dependency: ${name}`);
            return mocks[name];
        },
    });
    return {api: module.exports, calls};
};

test('Android requests foreground and notifications without ever requesting background', async () => {
    const foreground = {granted: true};
    const background = {granted: true};
    const {api, calls} = createTracking({foreground, background});
    const result = await api.requestLocationTrackingPermissions();
    assert.equal(result.foreground, foreground);
    assert.equal(result.background.granted, false);
    assert.deepEqual(calls, ['record-request', 'foreground', 'notifications']);
    assert.equal(result.background.granted, false);
});

test('Android still requests notifications when foreground location is denied', async () => {
    const {api, calls} = createTracking({foreground: {granted: false}});
    const result = await api.requestLocationTrackingPermissions();
    assert.equal(result.background.granted, false);
    assert.deepEqual(calls, ['record-request', 'foreground', 'notifications']);
});

test('iOS explains when Always permission is not granted', async () => {
    const {api} = createTracking({
        foreground: {granted: true, ios: {scope: 'whenInUse'}},
        background: {granted: false},
        platform: 'ios',
    });
    await assert.rejects(api.requestLocationTrackingPermissions(), /choose "Always"/);
});

test('Android 12 does not request notification permission', async () => {
    const {api, calls} = createTracking({foreground: {granted: true}, version: 32});
    const result = await api.requestLocationTrackingPermissions();
    assert.equal(result.notifications.granted, true);
    assert.deepEqual(calls, ['record-request', 'foreground']);
});

test('Android only starts after explicit call, with permissions and GPS', async () => {
    const started = [];
    const native = {getStatus: () => ({running: false}), startTracking: (...args) => started.push(args)};
    const {api} = createTracking({foreground: {granted: true}, native});
    assert.equal(started.length, 0);
    assert.equal((await api.getLocationTrackingPrerequisites()).hasBackgroundPermission, false);
    const result = await api.startLocationTrackingIfNeeded();
    assert.equal(result.started, true);
    assert.equal(started[0][0], 15000);
    assert.equal(started[0][3], 'Stop Tracking');
});

test('Android refuses to start for missing native build, notifications, location or GPS', async () => {
    await assert.rejects(createTracking({foreground: {granted: true}}).api.startLocationTrackingIfNeeded(), /development build/);
    const native = {getStatus: () => ({running: false}), startTracking: () => { throw new Error('must not start'); }};
    await assert.rejects(createTracking({foreground: {granted: true}, notifications: 'denied', native}).api.startLocationTrackingIfNeeded(), /notifications/);
    await assert.rejects(createTracking({foreground: {granted: false}, native}).api.startLocationTrackingIfNeeded(), /location access/);
    await assert.rejects(createTracking({foreground: {granted: true}, gps: false, native}).api.startLocationTrackingIfNeeded(), /device location services/);
});

test('iOS still requests background permission after foreground permission', async () => {
    const {api, calls} = createTracking({foreground: {granted: true}, background: {granted: true}, platform: 'ios'});
    assert.equal((await api.requestLocationTrackingPermissions()).background.granted, true);
    assert.deepEqual(calls, ['record-request', 'foreground', 'get-background', 'background']);
});

test('iOS persists foreground coordinates and reattaches the watch if the background task is already running', async () => {
    const persisted = [];
    let emit;
    const {api, calls} = createTracking({platform: 'ios', trackingStarted: true, persist: (points) => { persisted.push(points); return true; }, onWatch: (listener) => { emit = listener; }});
    assert.equal((await api.startLocationTrackingIfNeeded()).alreadyRunning, true);
    assert.equal(calls[0][0], 'watch');
    assert.equal(calls.length, 1);
    const point = {coords: {latitude: 40, longitude: 44}, timestamp: 1000};
    emit(point);
    assert.equal(persisted[0][0], point);
    assert.equal(api.getTrackingSnapshot().location, point);
});

test('Android emits live coordinates, observes notification stop, and acknowledges queued points', async () => {
    const callbacks = {};
    const received = [];
    const persisted = [];
    const acknowledged = [];
    const points = [{id: 7, latitude: 40.18, longitude: 44.51, timestamp: 1000}];
    let queued = points;
    const native = {
        getStatus: () => ({running: true}),
        addListener: (name, callback) => { callbacks[name] = callback; return {remove() { delete callbacks[name]; }}; },
        getPendingLocations: () => queued,
        acknowledgeLocations: (id) => { acknowledged.push(id); queued = []; },
        stopTracking: () => { callbacks.onTrackingState({running: false}); },
    };
    const {api} = createTracking({native, persist: (batch) => persisted.push(batch)});
    const unsubscribe = api.subscribeToTracking((state) => received.push(state));
    callbacks.onTrackingLocation(points[0]);
    await api.syncAndroidLocationQueue();
    assert.equal(received.at(-1).location.coords.latitude, 40.18);
    assert.equal(persisted[0][0].coords.longitude, 44.51);
    assert.deepEqual(acknowledged, [7]);
    await api.stopLocationTracking();
    assert.equal(api.getTrackingSnapshot().trackingStarted, false);
    unsubscribe();
    assert.deepEqual(Object.keys(callbacks), []);
});

test('Android keeps native points unacknowledged when there is no owner and retries them after login', async () => {
    const callbacks = {};
    const acknowledged = [];
    const points = [{id: 7, latitude: 40.18, longitude: 44.51, timestamp: 1000}];
    let owner = false;
    const native = {
        getStatus: () => ({running: true}),
        addListener: (name, callback) => { callbacks[name] = callback; return {remove() {}}; },
        getPendingLocations: () => points,
        acknowledgeLocations: (id) => acknowledged.push(id),
    };
    const {api} = createTracking({native, persist: () => owner});
    api.subscribeToTracking(() => {});
    await api.syncAndroidLocationQueue();
    assert.deepEqual(acknowledged, []);
    owner = true;
    await api.syncAndroidLocationQueue();
    assert.deepEqual(acknowledged, [7]);
});

test('foreground sync retries the JavaScript queue even when no native point is pending', async () => {
    const native = {getStatus: () => ({running: true}), getPendingLocations: () => []};
    const {api, calls} = createTracking({native});
    await api.syncAndroidLocationQueue();
    assert.deepEqual(calls, ['flush']);
});

test('Android retires the legacy task without registering or starting it', async () => {
    const {api, calls} = createTracking({});
    await api.retireLegacyAndroidTracking();
    assert.deepEqual(calls, ['registered', ['unregister', 'legacy']]);
});

test('the foreground notification stays ongoing and explicitly cannot auto-cancel', () => {
    const service = fs.readFileSync(path.join(__dirname, '..', 'modules/location-foreground/android/src/main/java/expo/modules/locationforeground/LocationForegroundService.kt'), 'utf8');
    assert.match(service, /\.setOngoing\(true\)/);
    assert.match(service, /\.setAutoCancel\(false\)/);
    assert.match(service, /stopForeground\(STOP_FOREGROUND_REMOVE\)/);
    assert.match(service, /stopTracking\(stoppedByUser = intent\.getBooleanExtra\(EXTRA_MANUAL, true\)\)/);
});

test('the native Android manifest and config plugin omit background location and register the private location service', async () => {
    const manifest = fs.readFileSync(path.join(__dirname, '..', 'modules/location-foreground/android/src/main/AndroidManifest.xml'), 'utf8');
    for (const permission of ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_LOCATION', 'ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) {
        assert.match(manifest, new RegExp(`uses-permission android:name="android.permission.${permission}"`));
    }
    assert.doesNotMatch(manifest, /ACCESS_BACKGROUND_LOCATION/);
    assert.match(manifest, /android:name="expo.modules.locationforeground.LocationForegroundService"/);
    assert.match(manifest, /android:exported="false"/);
    assert.match(manifest, /android:foregroundServiceType="location"/);
    const plugin = require('../plugins/withAndroidLocationForeground');
    const config = await plugin({}).mods.android.manifest({
        modRequest: {}, modResults: {manifest: {'uses-permission': [
            {$: {'android:name': 'android.permission.ACCESS_BACKGROUND_LOCATION'}},
            {$: {'android:name': 'android.permission.ACCESS_FINE_LOCATION'}},
        ], application: [{$: {'android:name': '.MainApplication'}}]}},
    });
    assert.equal(config.modResults.manifest['uses-permission'].length, 1);
    assert.equal(config.modResults.manifest.application[0].service[0].$['android:exported'], 'false');
    assert.equal(config.modResults.manifest.application[0].service[0].$['tools:node'], 'replace');
});
