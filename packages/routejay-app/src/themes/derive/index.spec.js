import { Validator } from 'jsonschema';
import omit from 'lodash/omit';
import themeSchema from 'themes/schema';
import dracula from 'themes/dark/dracula';
import grafito from 'themes/routejay/grafito.json';
import papel from 'themes/routejay/papel.json';
import { deriveTheme, deriveThemeFile } from './index';

const leafPaths = (value, prefix = '') =>
  value && typeof value === 'object'
    ? Object.entries(value).flatMap(([key, child]) => leafPaths(child, prefix ? `${prefix}.${key}` : key))
    : [prefix];

describe.each([['grafito', grafito], ['papel', papel]])('the %s theme file', (name, file) => {
  const theme = deriveThemeFile(file);

  it('derives a theme the app accepts', () => {
    const result = new Validator().validate(theme, themeSchema);
    expect(result.errors).toEqual([]);
  });

  it('sets every value a hand-written theme sets', () => {
    expect(leafPaths(theme).sort()).toEqual(leafPaths(dracula).sort());
  });
});

describe('deriveTheme', () => {
  it('names the palette colours that are missing', () => {
    const palette = omit(grafito.palette, ['bg', 'accent']);
    expect(() => deriveTheme({ mode: 'dark', palette })).toThrow('The theme palette is missing bg, accent');
  });

  it('replaces single values by their dotted path', () => {
    const theme = deriveTheme({ ...grafito, overrides: { 'request.methods.get': '#00ff00' } });
    expect(theme.request.methods.get).toBe('#00ff00');
    expect(theme.request.methods.post).toBe(grafito.palette.accent);
  });

  it('writes on the accent in whichever of background and text reads better on it', () => {
    expect(deriveThemeFile(grafito).button2.color.primary.text).toBe(grafito.palette.bg);
    expect(deriveThemeFile(papel).button2.color.primary.text).toBe(papel.palette.bg);
  });
});
