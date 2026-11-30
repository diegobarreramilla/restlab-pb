import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import translationEn from './translation/en.json';
import translationEs from './translation/es.json';

/**
 * The languages RestLab is translated into. A text missing from one of them falls back to English, so
 * an untranslated string shows in English instead of as its key. The main process validates
 * `display.language` against these same codes (bruno-electron store/preferences.js).
 */
export const SUPPORTED_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' }
];

const SUPPORTED_CODES = SUPPORTED_LANGUAGES.map((language) => language.code);

/**
 * The language to show for the `display.language` preference: a supported code is used as it is, and
 * 'system' (or anything unknown) follows the operating system's language when RestLab has it, else English.
 * Reading the system language is local; nothing is detected over the network.
 */
export const resolveLanguage = (preference, systemLanguage = typeof navigator !== 'undefined' ? navigator.language : 'en') => {
  if (SUPPORTED_CODES.includes(preference)) return preference;
  const system = String(systemLanguage || '').toLowerCase().split('-')[0];
  return SUPPORTED_CODES.includes(system) ? system : 'en';
};

i18n
  .use(initReactI18next) // passes i18n down to react-i18next
  .init({
    resources: {
      en: { translation: translationEn },
      es: { translation: translationEs }
    },
    lng: resolveLanguage('system'),
    fallbackLng: 'en',

    ns: 'translation', // Use translation as the default Namespace that will be loaded by default

    interpolation: {
      escapeValue: false // react already safes from xss
    }
  });

export default i18n;
