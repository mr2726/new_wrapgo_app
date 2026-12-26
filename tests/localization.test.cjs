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
const ru = require('../src/i18n/ru.json');
const runtime = () => load('src/i18n/translate.js', {'./en.json': en, './hy.json': hy, './ru.json': ru});

test('Armenian is default and all complete catalogs use identical keys and placeholders', () => {
    const i18n = runtime();
    assert.equal(i18n.getLanguage(), 'hy');
    assert.equal(i18n.t('Settings'), 'Կարգավորումներ');
    assert.equal(i18n.t('Settings', {}, 'en'), 'Settings');
    assert.equal(i18n.t('Settings', {}, 'ru'), 'Настройки');
    assert.deepEqual([...i18n.SUPPORTED_LANGUAGES], ['hy', 'en', 'ru']);
    assert.deepEqual(Object.keys(en).sort(), Object.keys(hy).sort());
    assert.deepEqual(Object.keys(en).sort(), Object.keys(ru).sort());
    for (const key of Object.keys(en)) {
        assert.equal(typeof hy[key], 'string');
        assert.ok(hy[key].length > 0);
        assert.equal(typeof ru[key], 'string');
        assert.ok(ru[key].length > 0);
        const placeholders = (value) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
        assert.deepEqual(placeholders(en[key]), placeholders(hy[key]), key);
        assert.deepEqual(placeholders(en[key]), placeholders(ru[key]), key);
    }
});

test('translations preserve user values, handle missing keys and switch from Armenian and Russian', () => {
    const i18n = runtime();
    assert.equal(i18n.t('Check {email} (and your current email) to confirm the email change. Your email will update after confirmation.', {email: 'a@example.com'}),
        'Ստուգեք թե՛ a@example.com հասցեին, թե՛ ձեր ընթացիկ հասցեին ուղարկված նամակները։ Հաստատումից հետո ձեր էլ․ փոստի հասցեն կփոխվի։');
    assert.equal(i18n.t('a@example.com'), 'a@example.com');
    assert.equal(i18n.t('Unknown dynamic backend message'), 'Unknown dynamic backend message');
    assert.equal(i18n.t('Contract starts: '), 'Պայմանագրի սկիզբը՝ ');
    i18n.setLanguage('en');
    assert.equal(i18n.t('Կարգավորումներ'), 'Settings');
    assert.equal(i18n.t('Week {number}', {number: 3}), 'Week 3');
    assert.equal(i18n.t('Contract starts: '), 'Contract starts: ');
    assert.equal(i18n.normalizeLanguage('unsupported'), 'hy');
    i18n.setLanguage('ru');
    assert.equal(i18n.t('Check {email} (and your current email) to confirm the email change. Your email will update after confirmation.', {email: 'a@example.com'}),
        'Проверьте почту a@example.com и текущий почтовый ящик, чтобы подтвердить изменение адреса. Адрес изменится после подтверждения.');
    assert.equal(i18n.t('Week {number}', {number: 3}), 'Неделя 3');
    assert.equal(i18n.t('Contract starts: '), 'Начало контракта: ');
    assert.equal(i18n.t('2.5 km'), '2.5 км');
    assert.equal(i18n.t('3 h'), '3 ч');
    assert.equal(i18n.t('a@example.com'), 'a@example.com');
    assert.equal(i18n.t('Unknown dynamic backend message'), 'Unknown dynamic backend message');
    assert.equal(i18n.t('Настройки', {}, 'en'), 'Settings');
    assert.equal(i18n.t('Настройки', {}, 'hy'), 'Կարգավորումներ');
    assert.equal(i18n.t('Կարգավորումներ'), 'Настройки');
    assert.equal(i18n.t('languageRuName'), 'Русский');
});

test('Russian dates use the Russian locale while existing locales are preserved', () => {
    const i18n = runtime();
    const date = new Date('2026-01-15T12:00:00Z');
    const options = {month: 'long', day: 'numeric', timeZone: 'UTC'};
    assert.equal(i18n.getLocale(), 'hy-AM');
    assert.equal(i18n.getLocale('en'), 'en-US');
    assert.equal(i18n.getLocale('ru'), 'ru-RU');
    assert.equal(i18n.getLocale('invalid'), 'hy-AM');
    i18n.setLanguage('ru');
    assert.equal(i18n.getLocale(), 'ru-RU');
    assert.equal(i18n.formatDate(date, options), new Intl.DateTimeFormat('ru-RU', options).format(date));
    assert.equal(i18n.formatDate(date, options, 'en'), new Intl.DateTimeFormat('en-US', options).format(date));
    assert.equal(i18n.formatDate(null), '-');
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
    await reloaded.index.saveLanguage('ru');
    const russian = make();
    await russian.index.loadLanguage();
    assert.equal(russian.translate.getLanguage(), 'ru');
    assert.equal(russian.index.getLocale(), 'ru-RU');
    fail = true;
    await assert.rejects(russian.index.saveLanguage('hy'), /storage failure/);
    assert.equal(russian.translate.getLanguage(), 'ru');
    assert.equal(storage.get(russian.translate.LANGUAGE_STORAGE_KEY), 'ru');
});

test('settings exposes all language choices and localized text swaps fonts in Armenian and Russian', () => {
    const settings = fs.readFileSync(path.join(__dirname, '..', 'src/Pages/Content/SettingsScreens/Settings.jsx'), 'utf8');
    assert.match(settings, /title: t\("Language"\)/);
    assert.match(settings, /select\('hy'\)/);
    assert.match(settings, /select\('en'\)/);
    assert.match(settings, /select\('ru'\)/);
    assert.match(settings, /subtitle: t\(languageNames\[language\]\)/);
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
    language = 'ru';
    assert.equal(component.Text({style}).props.style[1].fontFamily, 'NotoSans_700Bold');
    assert.equal(component.TextInput({style}).props.style[1].fontFamily, 'NotoSans_700Bold');
    assert.equal(component.Text({style: {fontFamily: 'LufgaRegular'}}).props.style[1].fontFamily, 'NotoSans_400Regular');
    assert.equal(component.Text({style: {fontFamily: 'LufgaMedium'}}).props.style[1].fontFamily, 'NotoSans_500Medium');
    assert.equal(component.Text({style: {fontFamily: 'LufgaSemiBold'}}).props.style[1].fontFamily, 'NotoSans_600SemiBold');
    const unknownStyle = {fontFamily: 'custom'};
    assert.equal(component.Text({style: unknownStyle}).props.style, unknownStyle);
    language = 'en';
    assert.equal(component.Text({style}).props.style, style);
    const app = fs.readFileSync(path.join(__dirname, '..', 'App.js'), 'utf8');
    for (const weight of ['400Regular', '500Medium', '600SemiBold', '700Bold']) {
        assert.ok(app.includes(`@expo-google-fonts/noto-sans/${weight}`));
        assert.ok(app.includes(`NotoSans_${weight},`));
    }
});

test('settings displays the selected language and invokes the Russian choice', async () => {
    let language = 'hy';
    let alert;
    let selected;
    const react = {
        useState: (value) => [value, () => {}],
        useRef: (value) => ({current: value}),
        useCallback: (callback) => callback,
        createElement: (type, props, ...children) => ({type, props, children}),
    };
    const i18n = runtime();
    const settings = load('src/Pages/Content/SettingsScreens/Settings.jsx', {
        react,
        'react-native': {StyleSheet: {create: (styles) => styles}, Alert: {alert: (...args) => { alert = args; }}},
        '../../../i18n/translate': i18n,
        '../../../components/ui/LocalizedText': {Text: 'Text'},
        '../../../components/ui/settingsButton': {SettingsButton: 'SettingsButton'},
        '../../../components/ui/topControl': {TopControl: 'TopControl'},
        '../../../components/screens/LiveTracking': 'LiveTracking',
        '../../../components/service/service': {logout: () => {}},
        '../../../i18n': {useLanguage: () => ({
            language, changeLanguage: async (next) => { selected = next; language = next; i18n.setLanguage(next); },
        })},
    }).default;
    const find = (node, predicate) => {
        if (!node || typeof node !== 'object') return;
        if (predicate(node)) return node;
        for (const child of node.children || []) {
            if (Array.isArray(child)) {
                for (const item of child) {
                    const found = find(item, predicate);
                    if (found) return found;
                }
            } else {
                const found = find(child, predicate);
                if (found) return found;
            }
        }
    };
    const languageButton = () => find(settings({}), (node) => node.type === 'SettingsButton' && node.props.title === i18n.t('Language'));
    assert.equal(languageButton().props.subtitle, 'Հայերեն');
    languageButton().props.onPress();
    assert.deepEqual(Array.from(alert[2], (button) => button.text), ['Հայերեն', 'English', 'Русский', 'Չեղարկել']);
    await alert[2][2].onPress();
    assert.equal(selected, 'ru');
    assert.equal(languageButton().props.subtitle, 'Русский');
    assert.equal(languageButton().props.title, 'Язык');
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
        'react-native': {Platform: {OS: 'ios'}},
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
