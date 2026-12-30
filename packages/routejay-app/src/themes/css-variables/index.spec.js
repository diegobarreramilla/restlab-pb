import builtInThemes from 'themes/index';
import { retiredThemes } from 'themes/retired';
import { globalCss } from '../../globalStyles';
import { flattenTheme, applyThemeVariables } from './index';

// Retired themes are still offered in the catalog and installed for whoever had one selected.
const themes = { ...builtInThemes, ...Object.fromEntries(Object.entries(retiredThemes).map(([id, { theme }]) => [id, theme])) };

// Only strings: any function here would be a theme interpolation that rebuilds the styles on every switch.
const globalCssText = () => globalCss.map((part) => (typeof part === 'string' ? part : '<interpolation>')).join('');

// Variables with a fallback (`var(--t-x, monospace)`) may be missing from a theme.
const variablesUsedBy = (css) => [...new Set([...css.matchAll(/var\((--t-[\w-]+)(,)?/g)].filter((m) => !m[2]).map((m) => m[1]))];

describe('theme CSS variables', () => {
  it('names each value after its path in the theme', () => {
    expect(flattenTheme({ text: '#fff', codemirror: { gutter: { bg: '#111' } }, border: { radius: { sm: 4 } } })).toEqual({
      '--t-text': '#fff',
      '--t-codemirror-gutter-bg': '#111',
      '--t-border-radius-sm': '4'
    });
  });

  it('writes them on the element, replacing the previous theme', () => {
    const element = document.createElement('div');
    applyThemeVariables({ text: '#000' }, element);
    applyThemeVariables({ text: '#fff' }, element);

    expect(element.style.getPropertyValue('--t-text')).toBe('#fff');
  });

  // A variable without a value makes its declaration invalid, so the global styles would lose that rule.
  describe('global styles', () => {
    const css = globalCssText();

    it('read nothing from the theme object', () => {
      expect(css).not.toContain('<interpolation>');
    });

    it('read the colors from variables', () => {
      expect(variablesUsedBy(css).length).toBeGreaterThan(50);
    });

    it.each(Object.keys(themes))('find every variable they read in the theme %s', (name) => {
      const variables = flattenTheme(themes[name]);
      const missing = variablesUsedBy(css).filter((variable) => !(variable in variables));

      expect(missing).toEqual([]);
    });
  });
});
