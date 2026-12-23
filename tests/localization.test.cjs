const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (file, mocks = {}) => {
    const code = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        babelrc: false, configFile: false,
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {
        module, exports: module.exports, console, Intl, Date,
        require: (name) => {
            if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
            return mocks[name];
        },
    });
    return module.exports;
};

const en = require('../src/i18n/en.json');
const hy = require('../src/i18n/hy.json');
const runtime = () => load('src/i18n/translate.js', {'./en.json': en, './hy.json': hy});

test('Armenian is default and both complete catalogs use identical keys and placeholders', () => {
    const i18n = runtime();
    assert.equal(i18n.getLanguage(), 'hy');
    assert.equal(i18n.t('Settings'), 'Կարգավորումներ');
    assert.equal(i18n.t('Settings', {}, 'en'), 'Settings');
    assert.deepEqual(Object.keys(en).sort(), Object.keys(hy).sort());
    for (const key of Object.keys(en)) {
        assert.equal(typeof hy[key], 'string');
        assert.ok(hy[key].length > 0);
        assert.deepEqual([...en[key].matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort(),
            [...hy[key].matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort(), key);
    }
});

test('translations preserve user values, handle missing keys and switch back from Armenian', () => {
    const i18n = runtime();
    assert.equal(i18n.t('Check {email} (and your current email) to confirm the email change. Your email will update after confirmation.', {email: 'a@example.com'}),
        'Ստուգեք a@example.com հասցեն (և ձեր ընթացիկ էլ․ փոստը)՝ փոփոխությունը հաստատելու համար։ Էլ․ փոստը կթարմացվի հաստատումից հետո։');
    assert.equal(i18n.t('a@example.com'), 'a@example.com');
    assert.equal(i18n.t('Unknown dynamic backend message'), 'Unknown dynamic backend message');
    assert.equal(i18n.t('Contract starts: '), 'Պայմանագրի սկիզբը՝ ');
    i18n.setLanguage('en');
    assert.equal(i18n.t('Կարգավորումներ'), 'Settings');
    assert.equal(i18n.t('Week {number}', {number: 3}), 'Week 3');
    assert.equal(i18n.t('Contract starts: '), 'Contract starts: ');
    assert.equal(i18n.normalizeLanguage('unsupported'), 'hy');
});

test('language preference survives reloads and a failed write restores the previous language', async () => {
    const storage = new Map();
    let fail = false;
    const asyncStorage = {
        getItem: async (key) => storage.get(key) ?? null,
        setItem: async (key, value) => {
            if (fail) throw new Error('storage failure');
            storage.set(key, value);
        },
    };
    const make = () => {
        const translate = runtime();
        const index = load('src/i18n/index.js', {
            react: {createContext: () => ({})},
            '@react-native-async-storage/async-storage': asyncStorage,
            './translate': translate,
        });
        return {index, translate};
    };
    const first = make();
    await first.index.loadLanguage();
    assert.equal(first.translate.getLanguage(), 'hy');
    await first.index.saveLanguage('en');
    assert.equal(storage.get(first.translate.LANGUAGE_STORAGE_KEY), 'en');
    const reloaded = make();
    await reloaded.index.loadLanguage();
    assert.equal(reloaded.translate.getLanguage(), 'en');
    fail = true;
    await assert.rejects(reloaded.index.saveLanguage('hy'), /storage failure/);
    assert.equal(reloaded.translate.getLanguage(), 'en');
    assert.equal(storage.get(reloaded.translate.LANGUAGE_STORAGE_KEY), 'en');
});

test('settings exposes both language choices and localized text swaps fonts only in Armenian', () => {
    const settings = fs.readFileSync(path.join(__dirname, '..', 'src/Pages/Content/SettingsScreens/Settings.jsx'), 'utf8');
    assert.match(settings, /title: t\("Language"\)/);
    assert.match(settings, /select\('hy'\)/);
    assert.match(settings, /select\('en'\)/);
    assert.match(settings, /changeLanguage\(next\)/);
    let language = 'hy';
    const native = {Text: 'Text', TextInput: 'TextInput', StyleSheet: {flatten: (style) => Array.isArray(style) ? Object.assign({}, ...style) : style}};
    const component = load('src/components/ui/LocalizedText.jsx', {
        react: {forwardRef: (fn) => fn, createElement: (type, props) => ({type, props})},
        'react-native': native,
        '../../i18n/translate': {getLanguage: () => language},
    });
    const style = {fontFamily: 'LufgaBold'};
    assert.equal(component.Text({style}).props.style[1].fontFamily, 'NotoSansArmenian_700Bold');
    assert.equal(component.TextInput({style}).props.style[1].fontFamily, 'NotoSansArmenian_700Bold');
    language = 'en';
    assert.equal(component.Text({style}).props.style, style);
});

test('logout preserves the selected language while clearing account data', async () => {
    const storage = new Map([['wrapgo-language', 'en'], ['userData', 'private']]);
    const service = load('src/components/service/service.js', {
        './supabase': {supabase: {auth: {signOut: async () => ({error: null})}}},
        '@react-native-async-storage/async-storage': {
            getItem: async (key) => storage.get(key),
            setItem: async (key, value) => storage.set(key, value),
            removeItem: async (key) => storage.delete(key),
            clear: async () => storage.clear(),
        },
        'expo-location': {hasStartedLocationUpdatesAsync: async () => false},
        'expo-image-manipulator': {},
        './location/weeklyStats': {},
        './location/constants': {},
        '../../utils/driverStatus': {},
        '../../i18n/translate': {LANGUAGE_STORAGE_KEY: 'wrapgo-language', getLanguage: () => 'hy', t: (key) => key},
    });
    await service.logout();
    assert.equal(storage.get('wrapgo-language'), 'en');
    assert.equal(storage.get('userData'), undefined);
    assert.equal(storage.get('howItWorksCompleted'), 'true');
});
