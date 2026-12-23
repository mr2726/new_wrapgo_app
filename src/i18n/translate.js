import en from './en.json';
import hy from './hy.json';
import ru from './ru.json';

export const DEFAULT_LANGUAGE = 'hy';
export const LANGUAGE_STORAGE_KEY = 'wrapgo-language';
export const LANGUAGES = {hy, en, ru};
export const SUPPORTED_LANGUAGES = Object.keys(LANGUAGES);
export const getLocale = (language = currentLanguage) => ({
    hy: 'hy-AM',
    en: 'en-US',
    ru: 'ru-RU',
}[normalizeLanguage(language)]);

let currentLanguage = DEFAULT_LANGUAGE;
const listeners = new Set();
const reverse = new Map([hy, ru].flatMap((dictionary) =>
    Object.entries(dictionary).map(([key, value]) => [value, key])));

export const normalizeLanguage = (value) => SUPPORTED_LANGUAGES.includes(value) ? value : DEFAULT_LANGUAGE;
export const getLanguage = () => currentLanguage;
export const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export function translate(key, params = {}, language = currentLanguage) {
    if (typeof key !== 'string') return key;
    const dictionary = LANGUAGES[normalizeLanguage(language)];
    const canonical = dictionary[key] !== undefined ? key : reverse.get(key) ?? key;
    const trimmed = canonical.trim();
    const leading = canonical.match(/^\s*/)[0];
    const trailing = canonical.match(/\s*$/)[0];
    if (normalizeLanguage(language) !== 'en') {
        const metric = canonical.match(/^(-?\d+(?:\.\d+)?)(k?)\s?(km|h)$/);
        if (metric) return `${metric[1]}${metric[2]} ${dictionary[metric[3]]}`;
    }
    const value = dictionary[canonical] ?? en[canonical] ??
        (dictionary[trimmed] !== undefined ? `${leading}${dictionary[trimmed]}${trailing}` : key);
    return value.replace(/\{(\w+)\}/g, (match, name) =>
        Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match);
}

export const t = translate;

export const formatDate = (date, options = {}, language = currentLanguage) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '-';
    return new Intl.DateTimeFormat(getLocale(language), options).format(date);
};

export function setLanguage(language) {
    currentLanguage = normalizeLanguage(language);
    listeners.forEach((listener) => listener(currentLanguage));
    return currentLanguage;
}
