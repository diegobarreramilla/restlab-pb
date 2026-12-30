/**
 * Appearance settings that apply to every theme: interface font and text size, density, corner radius, the gap
 * between panes and the Mosaico preset. Text size and radius rescale the theme's own tokens; the rest are CSS
 * variables and a class on the document root.
 */

// Mosaico: panes float apart with rounded corners, after tiling window managers.
export const MOSAICO_PRESET = { mosaico: true, paneGap: 8, radius: 10 };

// Panes edge to edge at the theme's own radius; what turning Mosaico off goes back to.
export const CLASSIC_PRESET = { mosaico: false, paneGap: 4, radius: 6 };

// Routejay's own look: Geist and Mosaico. Keep in sync with the appearance defaults in
// routejay-electron/src/store/preferences.js, which keeps the earlier look for whoever already had preferences.
export const APPEARANCE_DEFAULTS = {
  interfaceFont: 'geist',
  interfaceFontSize: 13,
  density: 'comfortable',
  ...MOSAICO_PRESET,
  transparentWindow: false,
  windowOpacity: 90
};

const SYSTEM_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export const INTERFACE_FONTS = {
  geist: `Geist, ${SYSTEM_STACK}`,
  inter: `Inter, ${SYSTEM_STACK}`,
  plex: `"IBM Plex Sans", ${SYSTEM_STACK}`,
  system: SYSTEM_STACK
};

const SYSTEM_MONO_STACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';

// Only what a machine reads: methods, addresses, variables, values and code. Each family with its own.
const MONO_FONTS = {
  geist: `"Geist Mono", ${SYSTEM_MONO_STACK}`,
  inter: SYSTEM_MONO_STACK,
  plex: `"IBM Plex Mono", ${SYSTEM_MONO_STACK}`,
  system: SYSTEM_MONO_STACK
};

const DENSITY_VARIABLES = {
  comfortable: { '--density-row-height': '1.6rem', '--density-tab-padding': '6px', '--density-table-row': '35px' },
  compact: { '--density-row-height': '1.35rem', '--density-tab-padding': '3px', '--density-table-row': '28px' }
};

const clamp = (value, min, max, fallback) => (Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback);

export const normalizeAppearance = (appearance = {}) => ({
  interfaceFont: INTERFACE_FONTS[appearance.interfaceFont] ? appearance.interfaceFont : APPEARANCE_DEFAULTS.interfaceFont,
  interfaceFontSize: clamp(appearance.interfaceFontSize, 11, 16, APPEARANCE_DEFAULTS.interfaceFontSize),
  density: DENSITY_VARIABLES[appearance.density] ? appearance.density : APPEARANCE_DEFAULTS.density,
  radius: clamp(appearance.radius, 0, 12, APPEARANCE_DEFAULTS.radius),
  paneGap: clamp(appearance.paneGap, 0, 12, APPEARANCE_DEFAULTS.paneGap),
  mosaico: typeof appearance.mosaico === 'boolean' ? appearance.mosaico : APPEARANCE_DEFAULTS.mosaico,
  transparentWindow: appearance.transparentWindow === true,
  windowOpacity: clamp(appearance.windowOpacity, 70, 100, APPEARANCE_DEFAULTS.windowOpacity)
});

const scaleSize = (size, factor) => {
  const match = /^([\d.]+)(rem|px)$/.exec(String(size));
  return match ? `${Number((Number(match[1]) * factor).toFixed(4))}${match[2]}` : size;
};

// The radius every built-in theme is drawn at, and its scale relative to that base step.
const THEME_BASE_RADIUS = 6;
const RADIUS_STEPS = { sm: 4 / 6, base: 1, md: 8 / 6, lg: 10 / 6, xl: 2 };

const seeThrough = (color, opacity) => `color-mix(in srgb, ${color} ${opacity}%, transparent)`;

/**
 * The theme with its text sizes and corner radii scaled to the appearance settings. In a see-through
 * window the main surfaces let the desktop show at the chosen opacity; editors stay halfway more
 * opaque so code keeps its contrast, and menus and dialogs stay solid.
 */
export const applyAppearanceToTheme = (theme, appearance, { windowTranslucent = false } = {}) => {
  const sizeFactor = appearance.interfaceFontSize / APPEARANCE_DEFAULTS.interfaceFontSize;
  const changesSize = sizeFactor !== 1 && theme.font?.size;
  const changesRadius = appearance.radius !== THEME_BASE_RADIUS && theme.border?.radius;
  const opacity = windowTranslucent && appearance.transparentWindow ? appearance.windowOpacity : 100;
  if (!changesSize && !changesRadius && opacity === 100) return theme;

  const scaled = { ...theme };
  if (changesSize) {
    scaled.font = {
      ...theme.font,
      size: Object.fromEntries(Object.entries(theme.font.size).map(([step, size]) => [step, scaleSize(size, sizeFactor)]))
    };
  }
  if (changesRadius) {
    scaled.border = {
      ...theme.border,
      radius: Object.fromEntries(Object.keys(theme.border.radius).map((step) => [
        step,
        `${Math.round(appearance.radius * (RADIUS_STEPS[step] ?? 1))}px`
      ]))
    };
  }
  if (opacity < 100) {
    const editorOpacity = Math.round((opacity + 100) / 2);
    scaled.bg = seeThrough(theme.bg, opacity);
    scaled.sidebar = { ...theme.sidebar, bg: seeThrough(theme.sidebar.bg, opacity) };
    scaled.codemirror = {
      ...theme.codemirror,
      bg: seeThrough(theme.codemirror.bg, editorOpacity),
      gutter: { ...theme.codemirror.gutter, bg: seeThrough(theme.codemirror.gutter.bg, editorOpacity) }
    };
  }
  return scaled;
};

/** CSS variables for the document root. */
export const appearanceVariables = (appearance) => ({
  '--ui-font': INTERFACE_FONTS[appearance.interfaceFont],
  '--ui-mono': MONO_FONTS[appearance.interfaceFont],
  // The title of a screen. The other sizes are the theme's `font.size`.
  '--text-title': `${Number(((24 * appearance.interfaceFontSize) / 13).toFixed(1))}px`,
  '--pane-gap': `${appearance.paneGap}px`,
  '--pane-radius': `${appearance.radius}px`,
  ...DENSITY_VARIABLES[appearance.density]
});

// Geist and IBM Plex ship with the app as Latin woff2 files and are loaded only when chosen.
export const loadAppearanceFonts = (appearance, codeFont) => {
  const loads = [];
  if (appearance.interfaceFont === 'geist') {
    loads.push(
      import('@fontsource/geist/latin-400.css'),
      import('@fontsource/geist/latin-500.css'),
      import('@fontsource/geist/latin-600.css')
    );
  }
  if (appearance.interfaceFont === 'geist' || /geist mono/i.test(codeFont || '')) {
    loads.push(import('@fontsource/geist-mono/latin-400.css'), import('@fontsource/geist-mono/latin-500.css'));
  }
  if (appearance.interfaceFont === 'plex') {
    loads.push(
      import('@fontsource/ibm-plex-sans/latin-400.css'),
      import('@fontsource/ibm-plex-sans/latin-500.css'),
      import('@fontsource/ibm-plex-sans/latin-600.css')
    );
  }
  if (appearance.interfaceFont === 'plex' || /ibm plex mono/i.test(codeFont || '')) {
    loads.push(import('@fontsource/ibm-plex-mono/latin-400.css'), import('@fontsource/ibm-plex-mono/latin-500.css'));
  }
  return Promise.all(loads);
};
