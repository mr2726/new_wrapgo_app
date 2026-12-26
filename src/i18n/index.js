import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, getLanguage, normalizeLanguage, setLanguage, subscribe, translate} from './translate';
export {DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, LANGUAGES, SUPPORTED_LANGUAGES, formatDate, getLanguage, getLocale, normalizeLanguage, setLanguage, t, translate} from './translate';

export async function loadLanguage() {
    try {
        setLanguage(await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY));
    } catch (error) {
        console.warn('[Localization] Could not load language:', error);
    }
    return getLanguage();
}

export async function saveLanguage(language) {
    const next = normalizeLanguage(language);
    const previous = getLanguage();
    setLanguage(next);
    try {
        await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch (error) {
        setLanguage(previous);
        throw error;
    }
    return next;
}

const LanguageContext = React.createContext(DEFAULT_LANGUAGE);

export function LanguageProvider({children}) {
    const [language, setStateLanguage] = React.useState(null);
    React.useEffect(() => {
        const listener = (next) => setStateLanguage(next);
        const unsubscribe = subscribe(listener);
        loadLanguage().then(setStateLanguage);
        return unsubscribe;
    }, []);
    return language === null ? null : React.createElement(
        LanguageContext.Provider, {value: language}, React.cloneElement(children, {language})
    );
}

export function useLanguage() {
    const language = React.useContext(LanguageContext);
    return {language, changeLanguage: saveLanguage};
}

export function useTranslation() {
    const language = React.useContext(LanguageContext);
    return (key, params) => translate(key, params, language);
}
