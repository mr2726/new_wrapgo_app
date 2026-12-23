const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const babel = require('@babel/core');

const load = (file, mocks) => {
    const code = babel.transformSync(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
        babelrc: false,
        configFile: false,
        plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
    }).code;
    const module = {exports: {}};
    vm.runInNewContext(code, {
        module, exports: module.exports,
        require: (name) => {
            const localized = require('./localizationMock.cjs')(name, mocks);
            if (localized) return localized;
            if (name.endsWith('.png')) return name;
            if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
            return mocks[name];
        },
    });
    return module.exports.default;
};

const renderer = () => {
    const states = [];
    let index = 0;
    return {
        reset: () => { index = 0; },
        createElement: (type, props, ...children) => ({type, props: props || {}, children}),
        useState: (initial) => {
            const slot = index++;
            if (!(slot in states)) states[slot] = initial;
            return [states[slot], (value) => {
                states[slot] = typeof value === 'function' ? value(states[slot]) : value;
            }];
        },
        useCallback: (callback) => callback,
        useEffect: () => {},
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

const native = {
    View: 'View', Text: 'Text', Image: 'Image', StyleSheet: {create: (value) => value},
};
const theme = {colors: {}, spacing: {lg: 16, md: 12, xl: 20}, typography: {}};
const insets = {top: 35, bottom: 18, left: 7, right: 11};
const safeArea = {useSafeAreaInsets: () => insets};
const flatten = (style) => (Array.isArray(style) ? Object.assign({}, ...style.map(flatten)) : {...style});

const page1 = () => {
    const React = renderer();
    const Page1 = load('src/Pages/Onboarding/Page1.js', {
        react: React, 'react-native': native, 'react-native-safe-area-context': safeArea, '../../styles/theme': theme,
    });
    return (props) => { React.reset(); return Page1(props); };
};

const onboarding = () => {
    const React = renderer();
    const Onboarding = load('src/Pages/Onboarding/OnboardingContent.js', {
        react: React, 'react-native': native, 'react-native-safe-area-context': safeArea,
        '../../styles/theme': theme, '../../components/ui/topSlide': {TopSlide: 'TopSlide'},
        '../../components/ui/buttons': {Button_: 'Button'}, './Page1': 'Page1',
        './Page2': 'Page2', './Page3': 'Page3',
    });
    return (props) => { React.reset(); return Onboarding(props); };
};

test('first-slide artwork reaches the screen edges without padding and controls remain inside safe insets', () => {
    const render = page1();
    const tree = render({header: 'progress', footer: 'button'});
    assert.equal(flatten(tree.props.style).paddingTop, undefined);
    assert.equal(flatten(tree.props.style).paddingLeft, undefined);
    assert.equal(flatten(tree.props.style).paddingRight, undefined);

    const artwork = find(tree, (node) => node.type === 'Image');
    assert.deepEqual(flatten(artwork.props.style), {
        position: 'absolute', top: 0, left: 0, right: 0, width: '100%', aspectRatio: 393 / 334,
    });
    assert.equal(artwork.props.resizeMode, 'contain');
    assert.equal(artwork.props.pointerEvents, 'none');
    assert.equal(artwork.children.length, 0);

    const controls = tree.children[1];
    assert.equal(flatten(controls.props.style).paddingTop, 51);
    assert.equal(flatten(controls.props.style).paddingLeft, 23);
    assert.equal(flatten(controls.props.style).paddingRight, 27);
    assert.equal(find(controls, (node) => node.type === 'View' && node.children[0] === 'progress') !== null, true);
    assert.equal(find(controls, (node) => node.type === 'View' && node.children[0] === 'button') !== null, true);
});

test('only the first slide owns its safe insets; other onboarding slides retain their existing padding', () => {
    const render = onboarding();
    let tree = render({setPage: () => {}});
    assert.equal(flatten(tree.props.style).paddingTop, undefined);
    assert.equal(flatten(tree.props.style).paddingLeft, undefined);
    assert.equal(flatten(tree.props.style).paddingRight, undefined);
    let page = find(tree, (node) => node.type === 'Page1');
    assert.equal(page.props.header.type, 'TopSlide');
    assert.equal(page.props.footer.type, 'Button');
    page.props.footer.props.onPress();

    tree = render({setPage: () => {}});
    assert.equal(flatten(tree.props.style).paddingTop, 51);
    assert.equal(flatten(tree.props.style).paddingLeft, 23);
    assert.equal(flatten(tree.props.style).paddingRight, 27);
    assert.equal(find(tree, (node) => node.type === 'Page2') !== null, true);
    find(tree, (node) => node.type === 'Button').props.onPress();

    let destination;
    tree = render({setPage: (page) => { destination = page; }});
    assert.equal(find(tree, (node) => node.type === 'Page3') !== null, true);
    const done = find(tree, (node) => node.type === 'Button');
    assert.equal(done.props.title, 'Done');
    done.props.onPress();
    assert.equal(destination, 'signupandsignin');
});

test('the app shell leaves onboarding edges open but keeps safe insets on the other routes', () => {
    const React = renderer();
    const Content = load('src/Pages/Content.js', {
        react: React, 'react-native': native, 'react-native-safe-area-context': safeArea, '../styles/theme': theme,
        './Onboarding/OnboardingContent': 'Onboarding',
        './SignupAndSignin/SignupAndSigninContent': 'Signup',
        './Verefiacation/VereficationContent': 'Verification', './Content/Content': 'ContentPage',
        '../components/screens/Success': 'Success', '../components/service/supabase': {supabase: {}},
    });
    const shell = (isLogined) => { React.reset(); return Content({isLogined}); };
    let tree = shell(false);
    assert.equal(flatten(tree.props.style).paddingTop, 0);
    assert.equal(flatten(tree.props.style).paddingBottom, 18);
    assert.equal(flatten(tree.props.style).paddingLeft, 0);
    assert.equal(flatten(tree.props.style).paddingRight, 0);
    find(tree, (node) => node.type === 'Onboarding').props.setPage('signupandsignin');
    tree = shell(false);
    assert.equal(flatten(tree.props.style).paddingTop, 35);
    assert.equal(flatten(tree.props.style).paddingBottom, 18);
    assert.equal(flatten(tree.props.style).paddingLeft, 23);
    assert.equal(flatten(tree.props.style).paddingRight, 27);
});
