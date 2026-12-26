const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (file, mocks = {}) => {
    const code = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        babelrc: false,
        configFile: false,
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {
        module,
        exports: module.exports,
        Date,
        Number,
        require: (name) => {
            const localized = require('./localizationMock.cjs')(name, mocks);
            if (localized) return localized;
            if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
            return mocks[name];
        },
    });
    return module.exports;
};

const time = load('src/utils/serviceVisitTime.js');

test('only valid future dates are accepted, including the current day', () => {
    const now = new Date(2026, 11, 3, 10, 30, 30);
    assert.equal(time.isFutureVisit(new Date(2026, 11, 2, 12), now), false);
    assert.equal(time.isFutureVisit(new Date(2026, 11, 3, 10, 30), now), false);
    assert.equal(time.isFutureVisit(new Date(2026, 11, 3, 10, 31), now), true);
    assert.equal(time.isFutureVisit(new Date('invalid'), now), false);
    assert.equal(time.nextVisitMinute(now).getTime(), new Date(2026, 11, 3, 10, 31).getTime());
});

test('changing month from the 31st retains the selected date and time', () => {
    const merged = time.mergeVisitDate(new Date(2027, 0, 31, 14, 45), new Date(2027, 1, 1));
    assert.equal(merged.getFullYear(), 2027);
    assert.equal(merged.getMonth(), 1);
    assert.equal(merged.getDate(), 1);
    assert.equal(merged.getHours(), 14);
    assert.equal(merged.getMinutes(), 45);
});

test('picker rejects past times and accepts a future time', () => {
    const alerts = [];
    const changes = [];
    let active = null;
    const React = {
        createElement: (type, props, ...children) => ({type, props: props || {}, children}),
        useState: () => [active, (value) => { active = value; }],
    };
    const pickerType = () => null;
    const native = {
        Alert: {alert: (...args) => alerts.push(args)},
        Platform: {OS: 'android'},
        Pressable: 'Pressable',
        Text: 'Text',
        View: 'View',
        StyleSheet: {create: (styles) => styles},
    };
    const {ServiceDateTimePicker} = load('src/components/ui/ServiceDateTimePicker.jsx', {
        react: React,
        'react-native': native,
        '@react-native-community/datetimepicker': {__esModule: true, default: pickerType},
        '../../styles/theme': {colors: {}, typography: {}},
        '../../utils/serviceVisitTime': time,
    });
    const find = (node, type) => {
        if (!node || typeof node !== 'object') return null;
        if (node.type === type) return node;
        for (const child of node.children || []) {
            const result = find(child, type);
            if (result) return result;
        }
        return null;
    };
    const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const props = {value: future, onChange: (value) => changes.push(value)};
    const tree = ServiceDateTimePicker(props);
    const field = find(tree, 'Pressable');
    field.props.onPress();
    const picker = find(ServiceDateTimePicker(props), pickerType);
    picker.props.onChange({type: 'set'}, new Date(Date.now() - 24 * 60 * 60 * 1000));
    assert.equal(changes.length, 0);
    assert.equal(alerts.length, 1);
    field.props.onPress();
    const nextPicker = find(ServiceDateTimePicker(props), pickerType);
    nextPicker.props.onChange({type: 'set'}, new Date(Date.now() + 48 * 60 * 60 * 1000));
    assert.equal(changes.length, 1);
    assert.equal(time.isFutureVisit(changes[0]), true);
});
