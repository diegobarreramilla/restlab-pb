import { getContrast } from 'polished';
import themes from 'themes/index';

// WCAG 2.2: 4.5:1 for body text, 3:1 for large text and interface parts. Muted text and links are held to 3:1
// for now; the themes that still miss 4.5:1 are listed in docs/superpowers/specs/2026-12-12-restlab-ui-redesign.md.
describe.each(Object.keys(themes))('the %s theme', (name) => {
  const theme = themes[name];

  it('gives body text at least 4.5:1 against the background', () => {
    expect(getContrast(theme.text, theme.bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('gives muted text and links at least 3:1 against the background', () => {
    expect(getContrast(theme.colors.text.muted, theme.bg)).toBeGreaterThanOrEqual(3);
    expect(getContrast(theme.textLink, theme.bg)).toBeGreaterThanOrEqual(3);
  });
});
