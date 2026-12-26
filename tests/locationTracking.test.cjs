const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (file, mocks) => {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const code = babel.transformSync(source, {
        babelrc: false,
        configFile: false,
        plugins: ['@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {
        module, exports: module.exports, console: {warn() {}},
        require: (name) => {
            const localized = require('./localizationMock.cjs')(name, mocks);
            if (localized) return localized;
            if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
            return mocks[name];
        },
    });
    return module.exports;
};

const queueKey = 'queue';
const ownerKey = 'owner';
const point = (timestamp, extra = {}) => ({
    coords: {latitude: 40.18, longitude: 44.51, speed: 12, accuracy: 10},
    timestamp, ...extra,
});

const setup = ({session = 'driver', online = true, upload} = {}) => {
    const storage = new Map();
    const calls = [];
    const state = {session, online};
    const AsyncStorage = {
        getItem: async (key) => storage.get(key) ?? null,
        setItem: async (key, value) => { storage.set(key, value); },
        removeItem: async (key) => { storage.delete(key); },
    };
    const api = load('src/components/service/location/sync.js', {
        '@react-native-async-storage/async-storage': AsyncStorage,
        'expo-network': {getNetworkStateAsync: async () => ({isConnected: state.online})},
        './constants': {LOCATION_DRIVER_STORAGE_KEY: ownerKey, LOCATION_QUEUE_STORAGE_KEY: queueKey, MAX_QUEUED_LOCATION_UPDATES: 10000},
        '../service': {uploadDriverLocationUpdatesV3: async (updates) => {
            calls.push(updates);
            if (upload) return upload(updates);
        }},
        '../supabase': {supabase: {auth: {getSession: async () => ({
            data: {session: state.session ? {user: {id: state.session}} : null},
        })}}},
    });
    return {api, calls, storage, state};
};

const queued = (storage) => JSON.parse(storage.get(queueKey) || '[]');

test('a failed upload rejects and a later flush retries instead of hanging', async () => {
    let fail = true;
    const {api, calls, storage} = setup({upload: async () => {
        if (fail) throw new Error('network failure');
    }});
    await api.enqueueLocationUpdates([point(1000)]);
    await assert.rejects(api.flushLocationQueue(), /network failure/);
    assert.equal(queued(storage).length, 1);
    fail = false;
    assert.equal(await api.flushLocationQueue(), true);
    assert.equal(calls.length, 2);
    assert.equal(queued(storage).length, 0);
});

test('offline and missing sessions keep points queued for a later retry', async () => {
    const {api, calls, storage, state} = setup({online: false});
    assert.equal(await api.persistLocationBatch([point(1000)]), true);
    assert.equal(await api.flushLocationQueue(), false);
    assert.equal(calls.length, 0);
    state.online = true;
    state.session = null;
    await assert.rejects(api.flushLocationQueue(), /authenticated driver session/);
    assert.equal(queued(storage).length, 1);
    assert.equal(calls.length, 0);
    state.session = 'driver';
    assert.equal(await api.flushLocationQueue(), true);
    assert.equal(calls.length, 1);
});

test('each GPS batch uploads immediately without waiting for a minute or 40 points', async () => {
    const {api, calls, storage} = setup();
    assert.equal(await api.persistLocationBatch([point(1000)]), true);
    assert.equal(await api.persistLocationBatch([point(2000)]), true);
    assert.deepEqual(calls.map((batch) => Array.from(batch, (item) => item.timestamp)), [[1000], [2000]]);
    assert.equal(queued(storage).length, 0);
});

test('a failed batch stays queued and is retried by the next GPS batch', async () => {
    let fail = true;
    const {api, calls, storage} = setup({upload: async () => {
        if (fail) throw new Error('network failure');
    }});
    assert.equal(await api.persistLocationBatch([point(1000)]), true);
    assert.equal(queued(storage).length, 1);
    fail = false;
    assert.equal(await api.persistLocationBatch([point(2000)]), true);
    assert.deepEqual(calls.map((batch) => batch.length), [1, 2]);
    assert.equal(queued(storage).length, 0);
});

test('duplicate native delivery does not queue the same point twice', async () => {
    const {api, storage} = setup({online: false});
    await api.enqueueLocationUpdates([point(1000)]);
    await api.enqueueLocationUpdates([point(1000), point(2000)]);
    assert.deepEqual(queued(storage).map((item) => item.timestamp), [1000, 2000]);
});

test('a location with no owner is not acknowledged and can be retried after login', async () => {
    const {api, calls, storage, state} = setup({session: null});
    assert.equal(await api.persistLocationBatch([point(1000)]), false);
    assert.equal(queued(storage).length, 0);
    state.session = 'driver';
    assert.equal(await api.persistLocationBatch([point(1000)]), true);
    assert.equal(calls.length, 1);
});

test('enqueue and flush are serialized so new points cannot be lost', async () => {
    let release;
    const blocker = new Promise((resolve) => { release = resolve; });
    let attempt = 0;
    const {api, calls, storage} = setup({upload: async () => {
        if (++attempt === 1) await blocker;
    }});
    await api.enqueueLocationUpdates([point(1000)]);
    const flushing = api.flushLocationQueue();
    await new Promise((resolve) => setImmediate(resolve));
    const enqueuing = api.enqueueLocationUpdates([point(2000)]);
    release();
    await flushing;
    await enqueuing;
    assert.equal(queued(storage).length, 1);
    assert.equal(queued(storage)[0].timestamp, 2000);
    await api.flushLocationQueue();
    assert.equal(calls.length, 2);
    assert.equal(queued(storage).length, 0);
});

test('successful chunks are removed while later failed chunks stay queued', async () => {
    let attempt = 0;
    const {api, storage} = setup({upload: async () => {
        if (++attempt === 2) throw new Error('second chunk');
    }});
    await api.enqueueLocationUpdates(Array.from({length: 26}, (_, i) => point(i + 1)));
    await assert.rejects(api.flushLocationQueue(), /second chunk/);
    assert.equal(queued(storage).length, 1);
    assert.equal(queued(storage)[0].timestamp, 26);
    await api.flushLocationQueue();
    assert.equal(queued(storage).length, 0);
});

test('a stored owner preserves headless points but another session cannot upload them', async () => {
    const {api, calls, storage, state} = setup({session: null});
    await api.setLocationTrackingDriver('driver');
    await api.persistLocationBatch([point(1000), point(2000, {mocked: true})]);
    assert.deepEqual(queued(storage).map((item) => item.driver_id), ['driver', 'driver']);
    assert.equal(queued(storage)[1].mocked, true);
    state.session = 'other';
    await assert.rejects(api.flushLocationQueue(), /different driver/);
    assert.equal(calls.length, 0);
    assert.equal(queued(storage).length, 2);
    await api.clearLocationQueue();
    assert.equal(storage.has(ownerKey), false);
    assert.equal(storage.has(queueKey), false);
});

test('the upload path sends all GPS points to the database RPC', async () => {
    const calls = [];
    const api = load('src/components/service/service.js', {
        './supabase': {supabase: {rpc: async (...args) => {
            calls.push(args);
            return {data: null, error: null};
        }}},
        '@react-native-async-storage/async-storage': {getItem: async () => null},
        'expo-location': {},
        'expo-image-manipulator': {},
        './location/weeklyStats': {},
        './location/constants': {},
        '../../utils/driverStatus': {},
    });
    const points = [1000, 2000].map((timestamp) => ({timestamp, latitude: 40.18, longitude: 44.51}));
    assert.equal((await api.uploadDriverLocationUpdatesV3(points)).uploaded, 2);
    assert.equal(calls[0][0], 'ingest_location_batch');
    assert.equal(calls[0][1].points, points);
});

test('the database mirrors each accepted GPS point to the latest driver location and backfills existing data', () => {
    const migration = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations/20261226_sync_driver_location_updates.sql'), 'utf8');
    assert.match(migration, /create table if not exists public\.driver_location_updates/);
    assert.match(migration, /after insert on public\.driver_location_points/);
    assert.match(migration, /where l\.user_id = point\.user_id/);
    assert.match(migration, /where id = latest_id and recorded_at < point\.recorded_at/);
    assert.match(migration, /insert into public\.driver_location_updates/);
    assert.match(migration, /order by user_id, recorded_at desc/);
    assert.match(migration, /perform public\.sync_driver_location_update\(point\)/);
});
