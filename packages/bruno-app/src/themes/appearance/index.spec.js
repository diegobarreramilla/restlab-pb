import themes from 'themes/index';
import {
  APPEARANCE_DEFAULTS,
  MOSAICO_PRESET,
  appearanceVariables,
  applyAppearanceToTheme,
  normalizeAppearance
} from './index';

describe('appearance', () => {
  it('fills in what is missing and keeps values in range', () => {
    expect(normalizeAppearance(undefined)).toEqual(APPEARANCE_DEFAULTS);
    expect(normalizeAppearance({ interfaceFont: 'comic', interfaceFontSize: 40, radius: -3, paneGap: 'wide', density: 'compact' }))
      .toEqual({ ...APPEARANCE_DEFAULTS, interfaceFontSize: 16, radius: 0, density: 'compact' });
    expect(normalizeAppearance({ ...MOSAICO_PRESET })).toMatchObject({ mosaico: true, paneGap: 8, radius: 10 });
  });

  it('leaves the theme as it is with the default settings', () => {
    expect(applyAppearanceToTheme(themes.dark, APPEARANCE_DEFAULTS)).toBe(themes.dark);
  });

  it('scales the theme text sizes and corner radii', () => {
    const scaled = applyAppearanceToTheme(themes.dark, { ...APPEARANCE_DEFAULTS, interfaceFontSize: 15.6, radius: 12 });
    expect(scaled.font.size.base).toBe('0.975rem');
    expect(scaled.border.radius).toMatchObject({ sm: '8px', base: '12px', xl: '24px' });
    expect(themes.dark.border.radius.base).toBe('6px');

    expect(applyAppearanceToTheme(themes.dark, { ...APPEARANCE_DEFAULTS, radius: 0 }).border.radius.md).toBe('0px');
  });

  it('sets the font, gap and density for the stylesheets', () => {
    const variables = appearanceVariables(normalizeAppearance({ interfaceFont: 'plex', paneGap: 10, density: 'compact' }));
    expect(variables['--ui-font']).toMatch(/^"IBM Plex Sans"/);
    expect(variables).toMatchObject({ '--pane-gap': '10px', '--density-row-height': '1.35rem', '--density-tab-padding': '3px' });
  });
});
