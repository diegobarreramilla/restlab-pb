import themes from 'themes/index';
import {
  APPEARANCE_DEFAULTS,
  CLASSIC_PRESET,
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

  it('starts a new install on IBM Plex and Mosaico, and keeps Mosaico off when chosen', () => {
    expect(APPEARANCE_DEFAULTS).toMatchObject({ interfaceFont: 'plex', ...MOSAICO_PRESET });
    expect(normalizeAppearance({ mosaico: false }).mosaico).toBe(false);
  });

  it('leaves the theme as it is at its own size and radius', () => {
    expect(applyAppearanceToTheme(themes.dark, { ...APPEARANCE_DEFAULTS, ...CLASSIC_PRESET })).toBe(themes.dark);
  });

  it('draws the default Mosaico corners', () => {
    expect(applyAppearanceToTheme(themes.dark, APPEARANCE_DEFAULTS).border.radius.base).toBe('10px');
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
    expect(variables['--ui-mono']).toMatch(/^"IBM Plex Mono"/);
    expect(variables).toMatchObject({ '--pane-gap': '10px', '--density-row-height': '1.35rem', '--density-tab-padding': '3px' });
  });
});

describe('see-through window', () => {
  const translucent = normalizeAppearance({ ...CLASSIC_PRESET, transparentWindow: true, windowOpacity: 80 });

  it('lets the main surfaces show the desktop, with editors more opaque', () => {
    const theme = applyAppearanceToTheme(themes.dark, translucent, { windowTranslucent: true });
    expect(theme.bg).toBe(`color-mix(in srgb, ${themes.dark.bg} 80%, transparent)`);
    expect(theme.sidebar.bg).toContain(' 80%');
    expect(theme.codemirror.bg).toContain(' 90%');
    expect(theme.modal).toBe(themes.dark.modal);
  });

  it('stays solid until the window itself is see-through', () => {
    expect(applyAppearanceToTheme(themes.dark, translucent, { windowTranslucent: false })).toBe(themes.dark);
    expect(normalizeAppearance({ windowOpacity: 20 }).windowOpacity).toBe(70);
  });
});
