import { getContrast } from 'polished';
import builtInThemes from 'themes/index';
import { retiredThemes } from 'themes/retired';
import { withLegibleSignals } from 'themes/legibility';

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

  it('gives methods, response status and the status bar at least 4.5:1 where they show, once the app adjusts them', () => {
    const shown = withLegibleSignals(theme);
    const methodColors = [...Object.values(shown.request.methods), shown.request.gql, shown.request.grpc, shown.request.ws];
    methodColors.forEach((color) => {
      expect(getContrast(color, shown.bg)).toBeGreaterThanOrEqual(4.5);
      expect(getContrast(color, shown.sidebar.bg)).toBeGreaterThanOrEqual(4.5);
    });
    ['responseOk', 'responseError', 'responseStatus'].forEach((key) => {
      expect(getContrast(shown.requestTabPanel[key], shown.bg)).toBeGreaterThanOrEqual(4.5);
    });
    expect(getContrast(shown.statusBar.color, shown.sidebar.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('leaves signal colours that already read alone', () => {
    const shown = withLegibleSignals(theme);
    Object.entries(theme.request.methods)
      .filter(([, color]) => getContrast(color, theme.bg) >= 4.5 && getContrast(color, theme.sidebar.bg) >= 4.5)
      .forEach(([method, color]) => expect(shown.request.methods[method]).toBe(color));
  });
});
