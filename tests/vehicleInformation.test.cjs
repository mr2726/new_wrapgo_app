const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (file, mocks, exportName = 'default') => {
    const code = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        babelrc: false,
        configFile: false,
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {
        module, exports: module.exports, console,
        require: (name) => {
            const localized = require('./localizationMock.cjs')(name, mocks);
            if (localized) return localized;
            if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
            return mocks[name];
        },
    });
    return module.exports[exportName];
};

const makeReact = (initialStates = []) => {
    let index = 0;
    let ranEffect = false;
    const states = [...initialStates];
    return {
        reset: () => { index = 0; },
        createElement: (type, props, ...children) => ({type, props: props || {}, children}),
        useState: (initial) => {
            const slot = index++;
            if (!(slot in states)) states[slot] = initial;
            return [states[slot], (value) => { states[slot] = value; }];
        },
        useEffect: (effect) => { if (!ranEffect) { ranEffect = true; effect(); } },
        useMemo: (fn) => fn(),
        useRef: (value) => ({current: value}),
    };
};
const find = (node, predicate) => {
    if (!node || typeof node !== 'object') return null;
    if (predicate(node)) return node;
    for (const child of node.children || []) {
        const found = find(child, predicate);
        if (found) return found;
    }
    return null;
};
const native = {
    View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable',
    StyleSheet: {create: (value) => value},
};
const theme = {colors: {}, spacing: {}, typography: {}};
const flush = () => new Promise((resolve) => setImmediate(resolve));

test('settings buttons align titles and subtitles and reserve space for both icons', () => {
    const Button = load('src/components/ui/settingsButton.jsx', {
        react: makeReact(), 'react-native': native, '../../styles/theme': {...theme, radius: {pill: 55}},
        '@expo/vector-icons': {Feather: 'Feather', MaterialCommunityIcons: 'MaterialCommunityIcons'},
    }, 'SettingsButton');
    const onPress = () => {};
    const style = {marginTop: 10};
    const tree = Button({title: 'Vehicle information', subtitle: 'Details', icon: 'car', onPress, style});
    assert.equal(tree.type, 'Pressable');
    assert.equal(tree.props.onPress, onPress);
    assert.equal(tree.props.style[0].minHeight, 46);
    assert.equal(tree.props.style[0].height, undefined);
    assert.equal(tree.props.style[0].alignItems, 'center');
    assert.equal(tree.props.style[1], style);
    const left = tree.children[0];
    assert.equal(left.props.style.flex, 1);
    assert.equal(left.props.style.minWidth, 0);
    assert.equal(left.props.style.alignItems, 'center');
    assert.equal(left.children[0].type, 'MaterialCommunityIcons');
    assert.equal(left.children[0].props.name, 'car-outline');
    assert.equal(left.children[0].props.style.flexShrink, 0);
    const text = left.children[1];
    assert.equal(text.props.style.alignItems, 'flex-start');
    assert.equal(text.props.style.justifyContent, 'center');
    assert.equal(text.props.style.flex, 1);
    assert.equal(text.children[0].props.style.textAlign, 'left');
    assert.equal(text.children[1].props.style.textAlign, 'left');
    assert.equal(text.children[0].props.style.maxWidth, '100%');
    assert.equal(text.children[1].props.style.maxWidth, '100%');
    assert.equal(tree.children[1].props.name, 'arrow-right');
    assert.equal(tree.children[1].props.style.flexShrink, 0);

    const single = Button({title: 'Personal information', icon: 'user'}).children[0];
    assert.equal(single.children[0].type, 'Feather');
    assert.equal(single.children[0].props.name, 'user');
    assert.equal(single.children[1].children[1], null);
    assert.equal(Button({title: 'Settings'}).children[0].children[0].props.name, 'settings');
    const settings = fs.readFileSync(path.join(__dirname, '..', 'src/Pages/Content/SettingsScreens/Settings.jsx'), 'utf8');
    assert.match(settings, /title: t\("Vehicle information"\),\s*icon\s*:\s*"car"/);
});

test('assigned vehicle lookup requests the plate for the authenticated driver', async () => {
    const calls = [];
    const vehicle = {plate: '12AA123'};
    const query = {
        select: (columns) => { calls.push(['select', columns]); return query; },
        eq: (field, value) => { calls.push(['eq', field, value]); return query; },
        order: (field, options) => { calls.push(['order', field, options]); return query; },
        limit: (count) => { calls.push(['limit', count]); return query; },
        maybeSingle: async () => ({data: vehicle, error: null}),
    };
    const supabase = {
        auth: {getUser: async () => ({data: {user: {email: 'driver@example.test'}}, error: null})},
        from: (table) => { calls.push(['from', table]); return query; },
    };
    const getMyVehicle = load('src/components/service/service.js', {
        './supabase': {supabase}, '@react-native-async-storage/async-storage': {},
        'expo-location': {}, 'expo-image-manipulator': {},
        './location/weeklyStats': {}, './location/constants': {}, '../../utils/driverStatus': {DRIVER_STATUS: {IN_PROGRESS: 'In Progress'}},
    }, 'getMyVehicle');
    assert.equal((await getMyVehicle()).plate, '12AA123');
    assert.ok(calls.some(([type, columns]) => type === 'select' && columns.includes('plate')));
    assert.ok(calls.some(([type, columns]) => type === 'select' && columns.includes('wraped') && columns.includes('wraped_at')));
    assert.ok(calls.some(([type, field, value]) => type === 'eq' && field === 'signeddriveremail' && value === 'driver@example.test'));
});

test('vehicle wrap lookup is scoped to the assigned invite code and tolerates an undeployed timestamp column', async () => {
    const calls = [];
    const query = {
        select: (columns) => { calls.push(['select', columns]); return query; },
        eq: (field, value) => { calls.push(['eq', field, value]); return query; },
        order: () => query, limit: () => query,
        maybeSingle: async () => calls.some(([type, columns]) => type === 'select' && columns.includes('wraped_at'))
            && calls.filter(([type]) => type === 'select').length === 1
                ? {error: {code: '42703', message: 'column vehicles.wraped_at does not exist'}}
                : {data: {wraped: true}, error: null},
    };
    const service = load('src/components/service/service.js', {
        './supabase': {supabase: {from: () => query}}, '@react-native-async-storage/async-storage': {},
        'expo-location': {}, 'expo-image-manipulator': {}, './location/weeklyStats': {}, './location/constants': {},
        '../../utils/driverStatus': {DRIVER_STATUS: {IN_PROGRESS: 'In Progress'}},
    }, 'getMyVehicle');
    assert.equal((await service('driver@example.test', 'ABC123')).wraped, true);
    assert.ok(calls.some(([type, field, value]) => type === 'eq' && field === 'invite_code' && value === 'ABC123'));
    assert.equal(calls.filter(([type]) => type === 'select').length, 2);
});

test('settings displays the assigned vehicle license plate', async () => {
    const React = makeReact();
    const vehicle = {mark: 'Toyota', model: 'Corolla', year: 2020, plate: '12AA123'};
    let requests = 0;
    const Screen = load('src/Pages/Content/SettingsScreens/VehicleInformation.jsx', {
        react: React, 'react-native': native, '../../../styles/theme': theme,
        '../../../components/ui/topControl': {TopControl: 'TopControl'},
        '../../../components/ui/NonEdditableInfo': {NonEditableInfo: 'Info'},
        '../../../components/service/service': {getMyVehicle: async () => { requests++; return vehicle; }},
    });
    Screen({});
    await flush();
    React.reset();
    const tree = Screen({});
    const plate = find(tree, (node) => node.type === 'Info' && node.props.label === 'License Plate');
    assert.equal(requests, 1);
    assert.equal(plate.props.value, '12AA123');
});

test('invite lookup stores a numeric vehicle year as text', async () => {
    const React = makeReact([
        {ownVehicle: false, otherVehicle: true},
        {input1: 'A', input2: 'B', input3: 'C', input4: '1', input5: '2', input6: '3'},
        '',
        false,
    ]);
    let data = {};
    const Screen = load('src/Pages/Verefiacation/VehicleType.js', {
        react: React, 'react-native': native, '../../styles/theme': theme,
        '../../components/ui/toggleButton': {ToggleButton_: 'Toggle'},
        '../../components/ui/OTPinput': {OTPinput: 'OTP'},
        '../../components/service/service': {getVehicleDataByOTP: async () => ({mark: 'Toyota', model: 'Corolla', year: 2020})},
    });
    Screen({collectedData: data, setCollectedData: (update) => { data = update(data); }});
    await flush();
    assert.equal(data.vehicleYear, '2020');
});

test('registration year input also displays a numeric existing value as text', () => {
    const React = makeReact();
    const Screen = load('src/Pages/Verefiacation/VehicleInfo.js', {
        react: React, 'react-native': native, '../../styles/theme': theme,
        '../../components/ui/inputs': {Input_: 'Input'},
    });
    const tree = Screen({collectedData: {vehicleYear: 2020}, setCollectedData: () => {}});
    const year = find(tree, (node) => node.type === 'Input' && node.props.label === 'Vehicle Year');
    assert.equal(year.props.value, '2020');
});
