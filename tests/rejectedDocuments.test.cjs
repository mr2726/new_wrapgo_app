const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (file, mocks) => {
    const code = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        babelrc: false, configFile: false,
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {
        module, exports: module.exports, console: {log() {}, error() {}, warn() {}},
        require: (name) => {
            const localized = require('./localizationMock.cjs')(name, mocks);
            if (localized) return localized;
            if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
            return mocks[name];
        },
    });
    return module.exports;
};

const renderer = () => {
    const slots = [];
    let index = 0;
    let component;
    let props;
    let tree;
    let queued = false;
    const render = () => { index = 0; tree = component(props); };
    const schedule = () => {
        if (queued) return;
        queued = true;
        queueMicrotask(() => { queued = false; render(); });
    };
    const React = {
        createElement: (type, props, ...children) => ({type, props: props || {}, children}),
        useState: (initial) => {
            const slot = index++;
            if (!(slot in slots)) slots[slot] = typeof initial === 'function' ? initial() : initial;
            return [slots[slot], (value) => {
                const next = typeof value === 'function' ? value(slots[slot]) : value;
                if (!Object.is(next, slots[slot])) { slots[slot] = next; schedule(); }
            }];
        },
        useRef: (initial) => {
            const slot = index++;
            if (!(slot in slots)) slots[slot] = {current: initial};
            return slots[slot];
        },
        useCallback: (callback) => callback,
        useEffect: (callback) => {
            const slot = index++;
            const previous = slots[slot];
            if (previous !== callback) {
                slots[slot] = callback;
                queueMicrotask(callback);
            }
        },
    };
    return {
        React,
        mount: (next, nextProps) => { component = next; props = nextProps; render(); },
        tree: () => tree,
    };
};
const find = (node, predicate) => {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    for (const child of node.children || []) {
        const match = find(child, predicate);
        if (match) return match;
    }
    return null;
};
const flush = () => new Promise((resolve) => setImmediate(resolve));
const theme = {colors: {}, spacing: {}, typography: {}};
const native = {View: 'View', Text: 'Text', Image: 'Image', ScrollView: 'ScrollView', StyleSheet: {create: (value) => value}};

const screen = (submit, driver = {}) => {
    const ui = renderer();
    const Screen = load('src/Pages/Verefiacation/RejectedVehicleDocuments.js', {
        react: ui.React, 'react-native': native, '../../styles/theme': theme,
        '../../components/ui/topControl': {TopControl: 'TopControl'},
        '../../components/ui/buttons': {Button_: 'Button'},
        '../../components/screens/Success': 'Success',
        '../../components/service/service': {resubmitDriverDocuments: submit},
        '../../state/DriverContext': {useDriver: () => driver},
        './VehicleDocuments': 'VehicleDocuments',
    }).default;
    return {ui, Screen};
};

test('only the documents screen is shown and submission starts after both photos', async () => {
    const calls = [];
    let applied;
    const s = screen(async (photos) => {
        calls.push(photos);
        return {userid: 'driver-1', status: 'In Progress'};
    }, {apply: (driver) => { applied = driver; }});
    let destination;
    s.ui.mount(s.Screen, {setLocalPage: (page) => { destination = page; }});
    let documents = find(s.ui.tree(), (node) => node.type === 'VehicleDocuments');
    assert.equal(documents.props.useSignedPreview, true);
    assert.equal(find(s.ui.tree(), (node) => node.type === 'Button'), null);
    documents.props.setCollectedData((data) => ({...data, vehicleRegistrationDoc: {frontView: 'front', backView: null}}));
    await flush();
    assert.equal(calls.length, 0);
    documents = find(s.ui.tree(), (node) => node.type === 'VehicleDocuments');
    documents.props.setCollectedData((data) => ({...data, vehicleRegistrationDoc: {...data.vehicleRegistrationDoc, backView: 'back'}}));
    await flush();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].frontView, 'front');
    assert.equal(calls[0].backView, 'back');
    assert.equal(applied.status, 'In Progress');
    assert.equal(find(s.ui.tree(), (node) => node.type === 'Success')?.props.title, 'Documents Submitted');
    const button = find(s.ui.tree(), (node) => node.type === 'Button');
    assert.equal(button.props.title, 'Go to Home');
    button.props.onPress();
    assert.equal(destination, 'home');
});

test('failed submission stays on the document screen and can be retried without re-uploading', async () => {
    let attempts = 0;
    const s = screen(async () => {
        if (++attempts === 1) throw new Error('Could not submit');
        return {status: 'In Progress'};
    });
    s.ui.mount(s.Screen, {setLocalPage: () => {}});
    find(s.ui.tree(), (node) => node.type === 'VehicleDocuments').props.setCollectedData({
        vehicleRegistrationDoc: {frontView: 'front', backView: 'back'},
    });
    await flush();
    assert.equal(attempts, 1);
    assert.equal(find(s.ui.tree(), (node) => node.type === 'Text' && node.children[0] === 'Could not submit') !== null, true);
    assert.equal(find(s.ui.tree(), (node) => node.type === 'Success'), null);
    const retry = find(s.ui.tree(), (node) => node.type === 'Button');
    assert.equal(retry.props.title, 'Retry submission');
    await retry.props.onPress();
    await flush();
    assert.equal(attempts, 2);
    assert.equal(find(s.ui.tree(), (node) => node.type === 'Success') !== null, true);
});

test('document uploads retain public links for resubmission and use signed previews separately', async () => {
    const ui = renderer();
    const calls = [];
    const VehicleDocuments = load('src/Pages/Verefiacation/VehicleDocuments.js', {
        react: ui.React, 'react-native': native, 'expo-image-picker': {
            launchCameraAsync: async () => ({assets: [{uri: 'file://photo.jpg', mimeType: 'image/jpeg'}]}),
        },
        '../../styles/theme': theme, '../../components/ui/upload': {UploadDocuments: 'Upload'},
        '../../components/service/service': {
            uploadImageToStorage: async (options) => {
                calls.push(options);
                return {path: options.storagePath, publicUrl: 'https://public.test/photo'};
            },
            signedUrl: async (path) => `signed:${path}`,
        },
        '../../components/service/photoPermissions': {requestPhotoPermission: async () => true},
        '../../components/service/supabase': {supabase: {auth: {getUser: async () => ({data: {user: {id: 'driver-1'}}})}}},
    }).default;
    let data = {vehicleRegistrationDoc: {frontView: null, backView: null}};
    ui.mount(VehicleDocuments, {collectedData: data, setCollectedData: (update) => { data = update(data); }, useSignedPreview: true});
    await find(ui.tree(), (node) => node.type === 'Upload').props.onPress();
    await flush();
    assert.equal(data.vehicleRegistrationDoc.frontView, 'https://public.test/photo');
    assert.equal(find(ui.tree(), (node) => node.type === 'Image').props.source.uri, `signed:${calls[0].storagePath}`);
    assert.equal(calls[0].bucket, 'documents');
});

test('the service calls the atomic RPC and rejects incomplete document submissions', async () => {
    const calls = [];
    const service = load('src/components/service/service.js', {
        './supabase': {supabase: {rpc: async (...args) => {
            calls.push(args);
            return {data: [{userid: 'driver-1', status: 'In Progress'}], error: null};
        }}},
        '@react-native-async-storage/async-storage': {}, 'expo-location': {}, 'expo-image-manipulator': {},
        './location/weeklyStats': {}, './location/constants': {}, '../../utils/driverStatus': {DRIVER_STATUS: {IN_PROGRESS: 'In Progress'}},
    });
    await assert.rejects(service.resubmitDriverDocuments({frontView: 'front'}), /front and back/);
    assert.equal(calls.length, 0);
    const driver = await service.resubmitDriverDocuments({frontView: 'front', backView: 'back'});
    assert.equal(driver.status, 'In Progress');
    assert.equal(calls[0][0], 'resubmit_driver_documents');
    assert.equal(calls[0][1].p_front, 'front');
    assert.equal(calls[0][1].p_back, 'back');
});

test('the migrations atomically update owned documents and compare text and UUID safely', () => {
    for (const file of ['20261222_resubmit_driver_documents.sql', '20261222_resubmit_driver_documents_fix.sql', '20261222_resubmit_driver_document_links.sql']) {
        const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations', file), 'utf8');
        assert.match(sql, /security definer/i);
        assert.match(sql, /where userid::text = owner_id::text for update/i);
        assert.match(sql, /where userid::text = owner_id::text\s+returning/i);
        assert.doesNotMatch(sql, /where userid = owner_id/i);
        assert.match(sql, /lower\(btrim\(signeddriveremail\)\) = lower\(btrim\(driver_record.email\)\)/i);
        assert.match(sql, /not in \('rejected', 'reject'\)/i);
        assert.match(sql, /update public\.vehicles\s+set registration_front = p_front, registration_back = p_back/i);
        assert.match(sql, /update public\.drivers\s+set status = 'In Progress'/i);
        assert.match(sql, /grant execute .* to authenticated/i);
    }
});

test('the public-link migration validates the owner folder but stores the original link', () => {
    for (const file of ['20261222_resubmit_driver_documents.sql', '20261222_resubmit_driver_document_links.sql']) {
        const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations', file), 'utf8');
        assert.match(sql, /when p_front ~ '\^https\?:\/\/\[\^\/\?#\]\+\/storage\/v1\/object\/public\/documents\//i);
        assert.match(sql, /substring\(p_front from '\/storage\/v1\/object\/public\/documents\/\(\[\^\?#\]\+\)'\)/i);
        assert.match(sql, /front_path not like owner_prefix/i);
        assert.match(sql, /back_path not like owner_prefix/i);
        assert.match(sql, /registration_front = p_front, registration_back = p_back/i);
    }
});
