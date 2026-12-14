import { getContrast } from 'polished';
import builtInThemes from 'themes/index';
import { retiredThemes } from 'themes/retired';

// Retired themes are still offered in the catalog and installed for whoever had one selected.
const themes = { ...builtInThemes, ...Object.fromEntries(Object.entries(retiredThemes).map(([id, { theme }]) => [id, theme])) };

// WCAG 2.2 AA: 4.5:1 for text of normal size, muted text and links included.
describe.each(Object.keys(themes))('the %s theme', (name) => {
  const theme = themes[name];

  it('gives body text at least 4.5:1 against the background', () => {
    expect(getContrast(theme.text, theme.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('gives muted text and links at least 4.5:1 against the background', () => {
    expect(getContrast(theme.colors.text.muted, theme.bg)).toBeGreaterThanOrEqual(4.5);
    expect(getContrast(theme.textLink, theme.bg)).toBeGreaterThanOrEqual(4.5);
  });
});
