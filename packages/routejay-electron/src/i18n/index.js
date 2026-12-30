/**
 * Text the main process shows itself: the application menu, native file dialogs and the About window.
 * The interface's own text lives in routejay-app (react-i18next); this follows the same rules on a smaller scale:
 * keys are `SECTION.UPPER_SNAKE`, every language has every key, and values take `{{variables}}`.
 */
const { get } = require('lodash');
const en = require('./translation/en.json');
const es = require('./translation/es.json');

const TRANSLATIONS = { en, es };
const SUPPORTED_CODES = Object.keys(TRANSLATIONS);

/**
 * Same rule as `resolveLanguage` in routejay-app/src/i18n/index.js, so the menu and the window speak one language:
 * 'system' (or anything unknown) follows the operating system's language when Routejay has it, else English.
 */
const resolveLanguage = (preference, systemLanguage = 'en') => {
  if (SUPPORTED_CODES.includes(preference)) return preference;
  const system = String(systemLanguage || '').toLowerCase().split('-')[0];
  return SUPPORTED_CODES.includes(system) ? system : 'en';
};

let currentLanguage = 'en';

const setLanguage = (preference, systemLanguage) => {
  currentLanguage = resolveLanguage(preference, systemLanguage);
  return currentLanguage;
};

const getLanguage = () => currentLanguage;

/** A key missing in the current language falls back to English, then to the key itself. */
const t = (key, values = {}) => {
  const template = get(TRANSLATIONS[currentLanguage], key) ?? get(TRANSLATIONS.en, key) ?? key;
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name) => (name in values ? String(values[name]) : match));
};

/**
 * An error whose message is translated, named after its kind so the renderer can tell cases apart without
 * reading the text: over IPC it arrives as "<kind>Error: <message>" (see isIpcErrorOfKind in routejay-app).
 */
const translatedError = (kind, key, values) => {
  const error = new Error(t(key, values));
  error.name = `${kind}Error`;
  return error;
};

module.exports = { t, translatedError, setLanguage, getLanguage, resolveLanguage, TRANSLATIONS };
