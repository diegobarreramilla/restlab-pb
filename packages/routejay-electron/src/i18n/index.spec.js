const { t, setLanguage, resolveLanguage, TRANSLATIONS, translatedError } = require('./index');

const flatten = (object, prefix = '') => Object.entries(object).flatMap(([key, value]) => (
  typeof value === 'object' ? flatten(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value]]
));
const variablesOf = (text) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1]).sort();

describe('main process translations', () => {
  afterEach(() => setLanguage('en'));

  const english = Object.fromEntries(flatten(TRANSLATIONS.en));

  it.each(Object.keys(TRANSLATIONS).filter((code) => code !== 'en'))('%s has every English key and the same variables', (code) => {
    const other = Object.fromEntries(flatten(TRANSLATIONS[code]));
    expect(Object.keys(other).sort()).toEqual(Object.keys(english).sort());
    Object.entries(english).forEach(([key, text]) => {
      expect({ key, variables: variablesOf(other[key]) }).toEqual({ key, variables: variablesOf(text) });
    });
  });

  it('follows the system language only when it is supported', () => {
    expect(resolveLanguage('system', 'es-MX')).toBe('es');
    expect(resolveLanguage('system', 'fr-FR')).toBe('en');
    expect(resolveLanguage('es', 'en-US')).toBe('es');
    expect(resolveLanguage(undefined, undefined)).toBe('en');
  });

  it('translates and fills variables in the chosen language', () => {
    setLanguage('es');
    expect(t('MENU.ABOUT', { appName: 'Routejay' })).toBe('Acerca de Routejay');
    setLanguage('en');
    expect(t('MENU.ABOUT', { appName: 'Routejay' })).toBe('About Routejay');
  });

  it('names a translated error after its kind, so the renderer can tell it apart without reading it', () => {
    setLanguage('es');
    const error = translatedError('AlreadyExists', 'ERRORS.PATH_ALREADY_EXISTS', { targetPathname: '/tmp/a.yaml' });
    setLanguage('en');
    expect(error.name).toBe('AlreadyExistsError');
    expect(String(error)).toBe('AlreadyExistsError: ruta: /tmp/a.yaml ya existe');
  });

  it('shows the key when no language has it', () => {
    expect(t('MENU.NOT_A_KEY')).toBe('MENU.NOT_A_KEY');
  });
});
