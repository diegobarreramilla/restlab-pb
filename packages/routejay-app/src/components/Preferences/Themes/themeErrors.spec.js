import { ThemeImportError } from 'themes/import';
import { catalogFailureMessage, importFailureReason } from './themeErrors';

const t = (key, values) => (values ? `${key} ${JSON.stringify(values)}` : key);
const fromMain = (code) => new Error(`Error invoking remote method 'renderer:themes:catalog': Error: ${code}`);

describe('theme errors', () => {
  it('names a code from the main process in the user\'s language', () => {
    expect(catalogFailureMessage(t, fromMain('STRICT_NETWORK'))).toBe('THEMES.CATALOG_STRICT');
    expect(catalogFailureMessage(t, fromMain('CATALOG_TOO_LARGE'))).toBe('THEMES.CATALOG_TOO_LARGE');
    expect(importFailureReason(t, fromMain('NOT_AN_OMARCHY_THEME'))).toBe('THEME_IMPORT.NOT_AN_OMARCHY_THEME');
  });

  it('reads anything else from the catalog as not reachable', () => {
    expect(catalogFailureMessage(t, new TypeError('fetch failed'))).toBe('THEMES.CATALOG_UNAVAILABLE');
    expect(catalogFailureMessage(t, fromMain('CATALOG_UNAVAILABLE (503)'))).toBe('THEMES.CATALOG_UNAVAILABLE');
  });

  it('passes on the import engine\'s own reasons, already translated', () => {
    const error = new ThemeImportError('palette is missing.');
    expect(catalogFailureMessage(t, error)).toBe('THEMES.IMPORT_FAILED {"reason":"palette is missing."}');
    expect(importFailureReason(t, error)).toBe('palette is missing.');
  });
});
