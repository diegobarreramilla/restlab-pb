import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import translations from './translation';

/**
 * The languages Routejay is translated into. A text missing from one of them falls back to English, so
 * an untranslated string shows in English instead of as its key. The main process validates
 * `display.language` against these same codes (routejay-electron store/preferences.js).
 */
export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' }
];

const SUPPORTED_CODES = SUPPORTED_LANGUAGES.map((language) => language.code);

/**
 * The language to show for the `display.language` preference: a supported code is used as it is, and
 * 'system' (or anything unknown) follows the operating system's language when Routejay has it, else English.
 * Reading the system language is local; nothing is detected over the network.
 */
export const resolveLanguage = (preference, systemLanguage = typeof navigator !== 'undefined' ? navigator.language : 'en') => {
  if (SUPPORTED_CODES.includes(preference)) return preference;
  const system = String(systemLanguage || '').toLowerCase().split('-')[0];
  return SUPPORTED_CODES.includes(system) ? system : 'en';
};

const REMEMBERED_LANGUAGE_KEY = 'routejay.language';

// The preferences arrive from the main process after the first screen is drawn, so the last language used is
// remembered here and the app opens in it.
const rememberedPreference = () => {
  try {
    return window.localStorage.getItem(REMEMBERED_LANGUAGE_KEY) || 'system';
  } catch (error) {
    return 'system';
  }
};

/**
 * Puts the interface in the language of the `display.language` preference. Call it before the state that
 * draws new screens changes: a component that is mounting while the language changes can miss the change.
 */
export const applyLanguage = (preference) => {
  try {
    window.localStorage.setItem(REMEMBERED_LANGUAGE_KEY, preference || 'system');
  } catch (error) {
    // Storage can be blocked; the next start then waits for the preferences.
  }
  const language = resolveLanguage(preference);
  if (i18n.language !== language) i18n.changeLanguage(language);
};

i18n
  .use(initReactI18next) // passes i18n down to react-i18next
  .init({
    resources: Object.fromEntries(SUPPORTED_CODES.map((code) => [code, { translation: translations[code] }])),
    lng: resolveLanguage(rememberedPreference()),
    fallbackLng: 'en',

    ns: 'translation', // Use translation as the default Namespace that will be loaded by default

    interpolation: {
      escapeValue: false // react already safes from xss
    }
  });

export default i18n;
