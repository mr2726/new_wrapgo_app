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
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {
        module, exports: module.exports, Date, Number, console,
        require: (name) => {
            const localized = require('./localizationMock.cjs')(name, mocks);
            if (localized) return localized;
            if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
            return mocks[name];
        },
    });
    return module.exports;
};

const createRenderer = () => {
    let slots = [];
    let index = 0;
    let component;
    let props;
    let pending = false;
    let active = true;
    let tree;
    const schedule = () => {
        if (pending || !active) return;
        pending = true;
        queueMicrotask(() => { pending = false; if (active) render(); });
    };
    const memo = (fn, deps) => {
        const slot = index++;
        const previous = slots[slot];
        if (!previous || !deps || deps.some((value, i) => !Object.is(value, previous.deps[i]))) {
            slots[slot] = {deps, value: fn()};
        }
        return slots[slot].value;
    };
    const React = {
        createElement: (type, props, ...children) => ({type, props: props || {}, children}),
        useState: (initial) => {
            const slot = index++;
            if (!(slot in slots)) slots[slot] = typeof initial === 'function' ? initial() : initial;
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
    const render = () => { index = 0; tree = component(props); };
    return {
        React,
        mount: (next, nextProps) => { component = next; props = nextProps; render(); },
        unmount: () => { active = false; slots.forEach((s) => s?.cleanup?.()); slots = []; },
        find: (predicate) => {
            const visit = (node) => {
                if (!node || typeof node !== 'object') return null;
                if (predicate(node)) return node;
                for (const child of node.children || []) {
                    const found = visit(child);
                    if (found) return found;
                }
                return null;
            };
            return visit(tree);
        },
    };
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));
const storage = () => {
    const data = new Map();
    return {
        getItem: async (key) => data.get(key) || null,
        setItem: async (key, value) => { data.set(key, value); },
    };
};
const native = {
    View: 'View', Text: 'Text', Image: 'Image', Pressable: 'Pressable',
    Alert: {alert: () => {}}, StyleSheet: {create: (value) => value},
};
const theme = {colors: {}, typography: {}};

test('a successfully uploaded photo is marked and restored after leaving the page', async () => {
    const persisted = storage();
    const launches = [];
    const updates = [];
    const vehicle = {left_img: null, right_img: null};
    const picker = {
        CameraType: {back: 'back'},
        launchCameraAsync: async (options) => { launches.push(options); return {assets: [{uri: 'photo'}]}; },
    };
    const make = () => {
        const renderer = createRenderer();
        const component = load('src/components/ui/ContractItem.jsx', {
            react: renderer.React, 'react-native': native,
            '@react-native-async-storage/async-storage': persisted,
            'expo-image-picker': picker, '../../styles/theme': theme,
            '../Icons': {Camera: 'Camera'},
            '../service/supabase': {supabase: {auth: {getUser: async () => ({data: {user: {id: 'user-1'}}})}}},
            '../../utils/campaign': {contractDuration: () => '-'},
            '../ui/buttons': {Button_: 'Button'},
            '../service/service': {
                getRegisteredServiceVisit: async () => null,
                getVehicleWrapPhotos: async () => ({...vehicle}),
                uploadImageToStorage: async () => ({publicUrl: 'stored-photo'}),
                updateVehicleWrapPhotos: async (value) => {
                    updates.push(value);
                    if (value.leftImageUrl) vehicle.left_img = value.leftImageUrl;
                    if (value.rightImageUrl) vehicle.right_img = value.rightImageUrl;
                    return {};
                },
            },
            '../../utils/serviceNavigation': {},
            '../service/photoPermissions': {requestPhotoPermission: async () => true},
        }).ContractItem;
        renderer.mount(component, {data: {}, contractId: 7, userData: {email: 'driver', carid: 'car'}, status: 'in progress'});
        return renderer;
    };
    const first = make();
    await flush();
    const left = first.find((node) => node.type === 'Pressable' && node.children.some((child) => child?.children?.includes('Left Side')));
    await left.props.onPress();
    await flush();
    assert.equal(launches[0].cameraType, 'back');
    assert.equal(launches[0].allowsEditing, false);
    assert.equal(updates[0].leftImageUrl, 'stored-photo');
    assert.ok(first.find((node) => node.type === 'Text' && node.children.includes('Left photo uploaded')));
    first.unmount();
    const second = make();
    await flush();
    assert.ok(second.find((node) => node.type === 'Text' && node.children.includes('Left photo uploaded')));
    assert.ok(second.find((node) => node.type === 'Text' && node.children.includes('Right Side')));
    const right = second.find((node) => node.type === 'Pressable' && node.children.some((child) => child?.children?.includes('Right Side')));
    await right.props.onPress();
    await flush();
    assert.equal(updates[1].leftImageUrl, 'stored-photo');
    assert.equal(updates[1].rightImageUrl, 'stored-photo');
    assert.ok(second.find((node) => node.type === 'Text' && node.children.includes('Right photo uploaded')));
    second.unmount();
});

test('deleted vehicle photos clear cached upload status and allow a fresh submission', async () => {
    const persisted = storage();
    const key = 'wrap-photos:user-1:7:car';
    await persisted.setItem(key, JSON.stringify({left: 'old-left', right: 'old-right'}));
    const updates = [];
    const vehicle = {left_img: null, right_img: null};
    const renderer = createRenderer();
    const component = load('src/components/ui/ContractItem.jsx', {
        react: renderer.React, 'react-native': native,
        '@react-native-async-storage/async-storage': persisted,
        'expo-image-picker': {
            CameraType: {back: 'back'},
            launchCameraAsync: async () => ({assets: [{uri: 'photo'}]}),
        },
        '../../styles/theme': theme, '../Icons': {Camera: 'Camera'},
        '../service/supabase': {supabase: {auth: {getUser: async () => ({data: {user: {id: 'user-1'}}})}}},
        '../../utils/campaign': {contractDuration: () => '-'}, '../ui/buttons': {Button_: 'Button'},
        '../service/service': {
            getRegisteredServiceVisit: async () => null,
            getVehicleWrapPhotos: async () => ({...vehicle}),
            uploadImageToStorage: async () => ({publicUrl: 'new-left'}),
            updateVehicleWrapPhotos: async (value) => { updates.push(value); return {}; },
        },
        '../../utils/serviceNavigation': {},
        '../service/photoPermissions': {requestPhotoPermission: async () => true},
    }).ContractItem;
    renderer.mount(component, {data: {}, contractId: 7, userData: {email: 'driver', carid: 'car'}, status: 'rejected'});
    await flush();
    const left = renderer.find((node) => node.type === 'Pressable' && node.children.some((child) => child?.children?.includes('Left Side')));
    const right = renderer.find((node) => node.type === 'Pressable' && node.children.some((child) => child?.children?.includes('Right Side')));
    assert.equal(left.props.disabled, false);
    assert.equal(right.props.disabled, false);
    assert.deepEqual(JSON.parse(await persisted.getItem(key)), {left: null, right: null});
    await left.props.onPress();
    assert.equal(updates[0].leftImageUrl, 'new-left');
    assert.equal(updates[0].rightImageUrl, null);
    renderer.unmount();
});

test('only the deleted side is cleared, including when stored photo URLs were normalized', async () => {
    const persisted = storage();
    const key = 'wrap-photos:user-1:7:car';
    await persisted.setItem(key, JSON.stringify({
        left: 'https://example.test/storage/v1/object/public/documents/vehicle-documents/user-1/wrap-left.jpg',
        right: 'old-right',
    }));
    const renderer = createRenderer();
    const component = load('src/components/ui/ContractItem.jsx', {
        react: renderer.React, 'react-native': native,
        '@react-native-async-storage/async-storage': persisted, 'expo-image-picker': {},
        '../../styles/theme': theme, '../Icons': {Camera: 'Camera'},
        '../service/supabase': {supabase: {auth: {getUser: async () => ({data: {user: {id: 'user-1'}}})}}},
        '../../utils/campaign': {contractDuration: () => '-'}, '../ui/buttons': {Button_: 'Button'},
        '../service/service': {
            getRegisteredServiceVisit: async () => null,
            getVehicleWrapPhotos: async () => ({left_img: 'vehicle-documents/user-1/wrap-left.jpg', right_img: null}),
        },
        '../../utils/serviceNavigation': {}, '../service/photoPermissions': {},
    }).ContractItem;
    renderer.mount(component, {data: {}, contractId: 7, userData: {email: 'driver', carid: 'car'}, status: 'in progress'});
    await flush();
    assert.ok(renderer.find((node) => node.type === 'Text' && node.children.includes('Left photo uploaded')));
    assert.ok(renderer.find((node) => node.type === 'Text' && node.children.includes('Right Side')));
    assert.equal(JSON.parse(await persisted.getItem(key)).right, null);
    renderer.unmount();
});

test('a photo deleted while the camera is open is not submitted again', async () => {
    const persisted = storage();
    await persisted.setItem('wrap-photos:user-1:7:car', JSON.stringify({left: null, right: 'old-right'}));
    const vehicle = {left_img: null, right_img: 'old-right'};
    const updates = [];
    const renderer = createRenderer();
    const component = load('src/components/ui/ContractItem.jsx', {
        react: renderer.React, 'react-native': native,
        '@react-native-async-storage/async-storage': persisted,
        'expo-image-picker': {
            CameraType: {back: 'back'},
            launchCameraAsync: async () => {
                vehicle.right_img = null;
                return {assets: [{uri: 'photo'}]};
            },
        },
        '../../styles/theme': theme, '../Icons': {Camera: 'Camera'},
        '../service/supabase': {supabase: {auth: {getUser: async () => ({data: {user: {id: 'user-1'}}})}}},
        '../../utils/campaign': {contractDuration: () => '-'}, '../ui/buttons': {Button_: 'Button'},
        '../service/service': {
            getRegisteredServiceVisit: async () => null,
            getVehicleWrapPhotos: async () => ({...vehicle}),
            uploadImageToStorage: async () => ({publicUrl: 'new-left'}),
            updateVehicleWrapPhotos: async (value) => { updates.push(value); return {}; },
        },
        '../../utils/serviceNavigation': {}, '../service/photoPermissions': {requestPhotoPermission: async () => true},
    }).ContractItem;
    renderer.mount(component, {data: {}, contractId: 7, userData: {email: 'driver', carid: 'car'}, status: 'in progress'});
    await flush();
    const left = renderer.find((node) => node.type === 'Pressable' && node.children.some((child) => child?.children?.includes('Left Side')));
    await left.props.onPress();
    await flush();
    assert.equal(updates[0].rightImageUrl, null);
    assert.ok(renderer.find((node) => node.type === 'Text' && node.children.includes('Right Side')));
    renderer.unmount();
});

test('returning from the camera keeps the upcoming contract mounted during refresh', async () => {
    const renderer = createRenderer();
    let appStateListener;
    let resolveRefresh;
    let delayRefresh = false;
    const rows = [{contract_id: 7, status: 'in progress'}];
    const component = load('src/Pages/Content/Contracts.js', {
        react: renderer.React,
        'react-native': {
            ...native, ScrollView: 'ScrollView',
            AppState: {addEventListener: (_, listener) => {
                appStateListener = listener;
                return {remove: () => {}};
            }},
        },
        '../../styles/theme': theme,
        '@react-native-async-storage/async-storage': {},
        '../../state/DriverContext': {useDriver: () => ({driver: {email: 'driver'}})},
        '../../utils/useContractVehicle': {useContractVehicle: () => null},
        '../../components/ui/segmentedControl': {SegmentedControl_: 'Segments'},
        '../../components/ui/topControl': {TopControl: 'TopControl'},
        '../../components/ui/ContractItem': {ContractItem: 'ContractItem'},
        '../../components/ui/ActiveContract': {ActiveContract: 'ActiveContract'},
        '../../components/screens/ServiceVisit': {ServiceVisit: 'ServiceVisit'},
        '../../components/service/service': {
            getSignedContracts: () => delayRefresh
                ? new Promise((resolve) => { resolveRefresh = resolve; })
                : Promise.resolve(rows),
            getCampaignById: async () => ({id: 7}),
        },
    }).default;
    renderer.mount(component, {setLocalPage: () => {}});
    await flush();
    renderer.find((node) => node.type === 'Segments').props.onValueChange('upcoming');
    await flush();
    assert.ok(renderer.find((node) => node.type === 'ContractItem'));
    delayRefresh = true;
    appStateListener('active');
    await flush();
    assert.ok(renderer.find((node) => node.type === 'ContractItem'));
    resolveRefresh(rows);
    await flush();
    renderer.unmount();
});

test('visit date is restored for the same user and contract', async () => {
    const persisted = storage();
    const time = load('src/utils/serviceVisitTime.js', {});
    const picker = 'DatePicker';
    const contract = {id: 7};
    const calls = [];
    const make = () => {
        const renderer = createRenderer();
        const component = load('src/components/screens/ServiceVisit.jsx', {
            react: renderer.React, 'react-native': native,
            '@react-native-async-storage/async-storage': persisted,
            '../../styles/theme': theme, '../Icons': {MapMark: 'MapMark'},
            '../ui/buttons': {Button_: 'Button'}, '../ui/ServiceDateTimePicker': {ServiceDateTimePicker: picker},
            '../ui/selectors': {Selector_: 'Selector'},
            '../service/service': {
                getServiceLocation: async () => [{id: 4, name: 'Service'}],
                getRegisteredServiceVisit: async (value) => { calls.push(value.contractId); return null; },
                sendServiceVisit: async () => {},
            },
            '../../utils/serviceNavigation': {buildCoordinate: () => null},
            '../../utils/serviceVisitTime': time,
        }).ServiceVisit;
        renderer.mount(component, {contract, contractId: 7, userId: 'user-1'});
        return renderer;
    };
    const first = make();
    await flush();
    const future = new Date(Date.now() + 86400000);
    first.find((node) => node.type === picker).props.onChange(future);
    await flush();
    first.unmount();
    const second = make();
    await flush();
    assert.equal(second.find((node) => node.type === picker).props.value.getTime(), future.getTime());
    assert.ok(calls.every((id) => id === 7));
    second.unmount();
});

test('a registered visit is restored from Supabase without offering a new date', async () => {
    const persisted = storage();
    const time = load('src/utils/serviceVisitTime.js', {});
    const renderer = createRenderer();
    const component = load('src/components/screens/ServiceVisit.jsx', {
        react: renderer.React, 'react-native': native,
        '@react-native-async-storage/async-storage': persisted,
        '../../styles/theme': theme, '../Icons': {MapMark: 'MapMark'},
        '../ui/buttons': {Button_: 'Button'}, '../ui/ServiceDateTimePicker': {ServiceDateTimePicker: 'DatePicker'},
        '../ui/selectors': {Selector_: 'Selector'},
        '../service/service': {
            getServiceLocation: async () => [{id: 4, name: 'Service'}],
            getRegisteredServiceVisit: async () => ({service_id: 4, visit_at: '2027-01-01T12:00:00Z'}),
        },
        '../../utils/serviceNavigation': {buildCoordinate: () => null},
        '../../utils/serviceVisitTime': time,
    }).ServiceVisit;
    renderer.mount(component, {contract: {id: 7}, contractId: 7, userId: 'user-1'});
    await flush();
    assert.equal(renderer.find((node) => node.type === 'DatePicker'), null);
    const button = renderer.find((node) => node.type === 'Button' && node.props.title === 'Open Map');
    assert.ok(button);
    assert.equal(button.props.disabled, false);
    renderer.unmount();
});
