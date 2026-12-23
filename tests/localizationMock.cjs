module.exports = (name, mocks = {}) => {
    if (name.endsWith('/i18n/translate')) {
        return {
            getLanguage: () => 'en',
            getLocale: () => 'en-US',
            LANGUAGE_STORAGE_KEY: 'wrapgo-language',
            t: (key, params = {}) => typeof key === 'string'
                ? key.replace(/\{(\w+)\}/g, (match, param) => params[param] ?? match)
                : key,
        };
    }
    if (name.endsWith('/LocalizedText')) {
        return {Text: mocks['react-native']?.Text || 'Text', TextInput: mocks['react-native']?.TextInput || 'TextInput'};
    }
    return null;
};
