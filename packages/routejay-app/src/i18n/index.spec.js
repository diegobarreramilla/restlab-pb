import i18n, { resolveLanguage, SUPPORTED_LANGUAGES } from './index';
import fs from 'fs';
import path from 'path';
import translations from './translation';

const { en, es } = translations;
import { explainRequestFailure } from 'utils/request-failures';

const flatten = (tree, prefix = '') =>
  Object.entries(tree).flatMap(([key, value]) => (typeof value === 'object' ? flatten(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]]));

const placeholders = (text) => [...String(text).matchAll(/\{\{(\w+)\}\}|<(\w+)\s*\/?>/g)].map((match) => match[1] || match[2]).sort();

describe('resolveLanguage', () => {
  it('uses a language the user chose', () => {
    expect(resolveLanguage('es', 'en-US')).toBe('es');
    expect(resolveLanguage('en', 'es-MX')).toBe('en');
  });

  it('follows the system for "system", when Routejay is translated into its language', () => {
    expect(resolveLanguage('system', 'es-MX')).toBe('es');
    expect(resolveLanguage('system', 'en-GB')).toBe('en');
  });

  it('falls back to English for a system language Routejay does not have, or an unknown preference', () => {
    expect(resolveLanguage('system', 'ja-JP')).toBe('en');
    expect(resolveLanguage('klingon', 'fr-FR')).toBe('en');
    expect(resolveLanguage(undefined, undefined)).toBe('en');
  });

  it('offers every language it can resolve to', () => {
    expect(SUPPORTED_LANGUAGES.map((language) => language.code)).toEqual(['en', 'es']);
  });
});

describe('translations', () => {
  const english = new Map(flatten(en));
  const spanish = new Map(flatten(es));

  // Plural forms differ by language (Spanish adds _many), so a plural key counts once whatever its forms
  const textKeys = (map) => [...new Set([...map.keys()].map((key) => key.replace(/_(zero|one|two|few|many|other)$/, '_PLURAL')))].sort();

  it('has every text in both languages', () => {
    expect(textKeys(spanish)).toEqual(textKeys(english));
  });

  it('keeps the same variables and markup in both languages', () => {
    const mismatched = [...english.entries()]
      .filter(([key, text]) => !/_one$/.test(key))
      .filter(([key, text]) => JSON.stringify(placeholders(text)) !== JSON.stringify(placeholders(spanish.get(key))))
      .map(([key]) => key);
    expect(mismatched).toEqual([]);
  });

  it('leaves no Spanish text empty', () => {
    expect([...spanish.entries()].filter(([, text]) => !String(text).trim()).map(([key]) => key)).toEqual([]);
  });
});

describe('translation files', () => {
  const folder = (code) => path.dirname(require.resolve(`./translation/${code}/index.js`));
  const jsonFiles = (code) => fs.readdirSync(folder(code)).filter((name) => name.endsWith('.json')).sort();
  const indexSource = (code) => fs.readFileSync(path.join(folder(code), 'index.js'), 'utf8');

  it('has a translation for every supported language', () => {
    expect(Object.keys(translations).sort()).toEqual(SUPPORTED_LANGUAGES.map((language) => language.code).sort());
  });

  it('gives every language the same files', () => {
    SUPPORTED_LANGUAGES.forEach(({ code }) => expect(jsonFiles(code)).toEqual(jsonFiles('en')));
  });

  it('loads every file of a language from its index', () => {
    SUPPORTED_LANGUAGES.forEach(({ code }) => {
      const missing = jsonFiles(code).filter((name) => !indexSource(code).includes(`'./${name}'`));
      expect({ code, missing }).toEqual({ code, missing: [] });
    });
  });

  it('gives every plural key all the plural forms its language uses', () => {
    // Spanish also has `many` (1000000 archivos): without that form i18next shows the bare key
    SUPPORTED_LANGUAGES.forEach(({ code }) => {
      const categories = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
      const missing = [];
      Object.entries(translations[code]).forEach(([section, keys]) => {
        const pluralBases = new Set(Object.keys(keys).filter((key) => /_(one|other)$/.test(key)).map((key) => key.replace(/_(one|other)$/, '')));
        pluralBases.forEach((base) => categories.forEach((category) => {
          if (!(`${base}_${category}` in keys)) missing.push(`${section}.${base}_${category}`);
        }));
      });
      expect({ code, missing }).toEqual({ code, missing: [] });
    });
  });

  it('keeps one section per file, named after it, so no file overwrites another', () => {
    SUPPORTED_LANGUAGES.forEach(({ code }) => {
      jsonFiles(code).forEach((name) => {
        const sections = Object.keys(JSON.parse(fs.readFileSync(path.join(folder(code), name), 'utf8')));
        expect({ name, sections }).toEqual({ name, sections: [name.replace(/\.json$/, '').toUpperCase().replace(/-/g, '_')] });
      });
    });
  });
});

describe('switching language', () => {
  afterEach(() => i18n.changeLanguage('en'));

  it('explains a failure in Spanish once the language is Spanish', async () => {
    await i18n.changeLanguage('es');
    const explanation = explainRequestFailure({ error: 'connect ECONNREFUSED 127.0.0.1:3000' });
    expect(explanation.text).toBe('No hay nada escuchando en el puerto 3000 de 127.0.0.1. Comprueba que tu servidor está en marcha y que el puerto de la URL es el que usa.');
  });

  it('uses the plural form of each language', async () => {
    await i18n.changeLanguage('es');
    expect(i18n.t('GIT.COMMIT_FILES', { count: 1 })).toBe('Hacer commit de 1 archivo');
    expect(i18n.t('GIT.COMMIT_FILES', { count: 3 })).toBe('Hacer commit de 3 archivos');
    expect(i18n.t('GIT.COMMIT_FILES', { count: 1000000 })).toBe('Hacer commit de 1000000 archivos');
  });
});
