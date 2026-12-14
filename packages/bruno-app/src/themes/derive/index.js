import { darken, getContrast, mix, readableColor, rgba } from 'polished';
import { set } from 'lodash';

export const PALETTE_KEYS = [
  'bg', 'bgAlt', 'surface', 'overlay', 'fg', 'fgMuted', 'accent', 'accentAlt',
  'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink'
];

const SHADOWS = {
  dark: {
    sm: '0 1px 3px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(0, 0, 0, 0.2)',
    md: '0 2px 8px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(0, 0, 0, 0.3)',
    lg: '0 2px 12px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(0, 0, 0, 0.3)',
    tip: '0 4px 12px rgba(0, 0, 0, 0.4)'
  },
  light: {
    sm: '0 1px 2px rgba(0, 0, 0, 0.06), 0 0 0 1px rgba(0, 0, 0, 0.04)',
    md: '0 2px 8px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(0, 0, 0, 0.05)',
    lg: '0 4px 16px rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(0, 0, 0, 0.05)',
    tip: '0 4px 12px rgba(0, 0, 0, 0.08)'
  }
};

// The colour moved towards `towards` just far enough to read at 4.5:1 (WCAG AA) on `background`.
const legibleOn = (background, color, towards) => {
  let legible = color;
  for (let step = 1; getContrast(legible, background) < 4.5 && step <= 20; step += 1) {
    legible = mix(step / 20, towards, color);
  }
  return legible;
};

// Builds a complete theme of the current schema (themes/schema/oss.js) from a 16-colour palette, so a theme is
// a short data file instead of ~650 lines of code. `overrides` replaces single values by their dotted path.
export const deriveTheme = ({ mode, palette, overrides = {} }) => {
  const missing = PALETTE_KEYS.filter((key) => !palette[key]);
  if (missing.length) {
    throw new Error(`The theme palette is missing ${missing.join(', ')}`);
  }

  const p = palette;
  const isDark = mode === 'dark';
  const shadow = SHADOWS[isDark ? 'dark' : 'light'];
  const crust = isDark ? darken(0.03, p.bgAlt) : darken(0.04, p.bgAlt);
  const strongLine = mix(0.5, p.overlay, p.fgMuted);
  const hover = mix(0.5, p.surface, p.overlay);
  const tint = (amount) => rgba(isDark ? '#ffffff' : '#000000', amount);
  const onColor = (color) => readableColor(color, isDark ? p.bg : p.fg, isDark ? p.fg : p.bg, false);
  const onAccent = onColor(p.accent);

  const theme = {
    mode,
    brand: p.accent,
    text: p.fg,
    textLink: legibleOn(p.bg, p.accent, p.fg),
    draftColor: p.orange,
    bg: p.bg,
    primary: { solid: p.accent, text: p.accent, strong: p.accent, subtle: p.accent },
    ws: { activeMessage: { label: p.accent } },
    accents: { primary: p.accent },
    background: {
      base: p.bg,
      mantle: p.bgAlt,
      crust,
      surface0: p.surface,
      surface1: p.overlay,
      surface2: strongLine
    },
    status: {
      info: { background: rgba(p.cyan, 0.15), text: p.cyan, border: p.cyan },
      success: { background: rgba(p.green, 0.15), text: p.green, border: p.green },
      warning: { background: rgba(p.orange, 0.15), text: p.orange, border: p.orange },
      danger: { background: rgba(p.red, 0.15), text: p.red, border: p.red }
    },
    overlay: { overlay2: strongLine, overlay1: p.overlay, overlay0: hover },
    font: {
      size: { xs: '0.6875rem', sm: '0.75rem', base: '0.8125rem', md: '0.875rem', lg: '1rem', xl: '1.125rem' }
    },
    shadow: { sm: shadow.sm, md: shadow.md, lg: shadow.lg },
    border: {
      radius: { sm: '4px', base: '6px', md: '8px', lg: '10px', xl: '12px' },
      border3: strongLine,
      border2: p.overlay,
      border1: p.surface,
      border0: p.bgAlt,
      subtle: p.surface
    },
    colors: {
      text: {
        white: p.fg,
        green: p.green,
        danger: p.red,
        warning: p.orange,
        muted: p.fgMuted,
        purple: p.purple,
        yellow: p.yellow,
        subtext2: p.fg,
        subtext1: p.fgMuted,
        subtext0: p.fgMuted
      },
      bg: { danger: p.red },
      accent: p.accent
    },
    input: {
      bg: 'transparent',
      border: p.overlay,
      focusBorder: p.accent,
      placeholder: { color: p.fgMuted, opacity: 0.6 }
    },
    sidebar: {
      color: p.fg,
      muted: p.fgMuted,
      bg: p.bgAlt,
      dragbar: { border: p.surface, activeBorder: p.overlay },
      collection: {
        item: {
          bg: p.bgAlt,
          hoverBg: p.surface,
          focusBorder: p.overlay,
          indentBorder: p.surface,
          active: { indentBorder: p.surface },
          example: { iconColor: p.fgMuted }
        }
      },
      dropdownIcon: { color: p.fg }
    },
    dropdown: {
      color: p.fg,
      iconColor: p.fg,
      bg: p.bgAlt,
      hoverBg: p.surface,
      shadow: 'none',
      border: p.overlay,
      separator: p.surface,
      selectedColor: p.accent,
      mutedText: p.fgMuted
    },
    workspace: { accent: p.accent, border: p.overlay, button: { bg: p.surface } },
    request: {
      methods: {
        get: p.green,
        post: p.accent,
        put: p.yellow,
        delete: p.red,
        patch: p.orange,
        options: p.cyan,
        head: p.purple
      },
      grpc: p.cyan,
      ws: p.yellow,
      gql: p.pink
    },
    requestTabPanel: {
      url: { bg: p.bg, icon: p.fg, iconDanger: p.red, border: `solid 1px ${p.surface}` },
      dragbar: { border: p.overlay, activeBorder: p.accent },
      responseStatus: p.fg,
      responseOk: p.green,
      responseError: p.red,
      responsePending: p.accent,
      responseOverlayBg: rgba(p.bg, 0.6),
      card: { bg: p.bgAlt, border: 'transparent', hr: p.surface },
      graphqlDocsExplorer: { bg: p.bg, color: p.fg }
    },
    modal: {
      title: { color: p.fg, bg: p.bgAlt },
      body: { color: p.fg, bg: p.bgAlt },
      input: { bg: 'transparent', border: p.overlay, focusBorder: p.accent },
      backdrop: { opacity: 0.3 }
    },
    button: {
      secondary: { color: onAccent, bg: p.accent, border: p.accent, hoverBorder: p.accentAlt },
      close: { color: p.fg, bg: 'transparent', border: 'transparent', hoverBorder: '' },
      disabled: { color: p.fgMuted, bg: p.overlay, border: p.overlay },
      danger: { color: onColor(p.red), bg: p.red, border: p.red }
    },
    button2: {
      color: {
        primary: { bg: p.accent, text: onAccent, border: p.accent },
        light: { bg: rgba(p.accent, 0.08), text: p.accent, border: rgba(p.accent, 0.06) },
        secondary: { bg: p.bgAlt, text: p.fg, border: p.overlay },
        success: { bg: p.green, text: onColor(p.green), border: p.green },
        warning: { bg: p.yellow, text: onColor(p.yellow), border: p.yellow },
        danger: { bg: p.red, text: onColor(p.red), border: p.red }
      }
    },
    tabs: {
      marginRight: '1.2rem',
      active: { fontWeight: 400, color: p.fg, border: p.accent },
      secondary: {
        active: { bg: p.surface, color: p.fg },
        inactive: { bg: p.surface, color: p.fg }
      }
    },
    requestTabs: {
      color: p.fg,
      bg: p.bgAlt,
      bottomBorder: p.surface,
      icon: { color: p.fgMuted, hoverColor: p.fg, hoverBg: p.bg },
      example: { iconColor: p.fgMuted }
    },
    codemirror: {
      bg: p.bg,
      border: p.bg,
      placeholder: { color: p.fgMuted, opacity: 0.5 },
      gutter: { bg: p.bg },
      variable: { valid: p.green, invalid: p.red, prompt: p.accent },
      tokens: {
        definition: p.green,
        property: p.cyan,
        string: p.yellow,
        number: p.purple,
        atom: p.purple,
        variable: p.fg,
        keyword: p.pink,
        comment: p.fgMuted,
        operator: p.pink,
        tag: p.pink,
        tagBracket: p.fgMuted
      },
      searchLineHighlightCurrent: rgba(p.accent, 0.15),
      searchMatch: p.yellow,
      searchMatchActive: p.orange
    },
    table: {
      border: p.surface,
      thead: { color: p.fg },
      striped: p.bgAlt,
      input: { color: p.fg }
    },
    plainGrid: { hoverBg: p.surface },
    scrollbar: { color: p.surface },
    dragAndDrop: {
      border: p.overlay,
      borderStyle: '2px solid',
      hoverBg: rgba(p.overlay, 0.15),
      transition: 'all 0.1s ease'
    },
    infoTip: { bg: p.bgAlt, border: p.overlay, boxShadow: shadow.tip },
    statusBar: { border: p.surface, color: p.fgMuted },
    console: {
      bg: p.bg,
      headerBg: p.bgAlt,
      contentBg: p.bg,
      border: p.surface,
      titleColor: p.fg,
      countColor: p.fgMuted,
      buttonColor: p.fg,
      buttonHoverBg: tint(0.1),
      buttonHoverColor: p.fg,
      messageColor: p.fg,
      timestampColor: p.fgMuted,
      emptyColor: p.fgMuted,
      logHoverBg: tint(0.05),
      resizeHandleHover: p.accent,
      resizeHandleActive: p.accent,
      dropdownBg: p.bgAlt,
      dropdownHeaderBg: p.surface,
      optionHoverBg: tint(0.05),
      optionLabelColor: p.fg,
      optionCountColor: p.fgMuted,
      checkboxColor: p.accent,
      scrollbarTrack: p.bgAlt,
      scrollbarThumb: p.overlay,
      scrollbarThumbHover: strongLine
    },
    grpc: {
      tabNav: {
        container: { bg: p.bgAlt },
        button: {
          active: { bg: p.surface, color: p.fg },
          inactive: { bg: 'transparent', color: p.fgMuted }
        }
      },
      importPaths: {
        header: { text: p.fgMuted, button: { color: p.fgMuted, hoverColor: p.fg } },
        error: { bg: 'transparent', text: p.red, link: { color: p.red, hoverColor: p.orange } },
        item: {
          bg: 'transparent',
          hoverBg: tint(0.05),
          text: p.fg,
          icon: p.fgMuted,
          checkbox: { color: p.fg },
          invalid: { opacity: 0.6, text: p.red }
        },
        empty: { text: p.fgMuted },
        button: { bg: p.accent, color: onAccent, border: p.accent, hoverBorder: p.accentAlt }
      },
      protoFiles: {
        header: { text: p.fgMuted, button: { color: p.fgMuted, hoverColor: p.fg } },
        error: { bg: 'transparent', text: p.red, link: { color: p.red, hoverColor: p.orange } },
        item: {
          bg: 'transparent',
          hoverBg: tint(0.05),
          selected: { bg: rgba(p.accent, 0.2), border: p.accent },
          text: p.fg,
          secondaryText: p.fgMuted,
          icon: p.fgMuted,
          invalid: { opacity: 0.6, text: p.red }
        },
        empty: { text: p.fgMuted },
        button: { bg: p.accent, color: onAccent, border: p.accent, hoverBorder: p.accentAlt }
      }
    },
    deprecationWarning: { bg: rgba(p.red, 0.1), border: rgba(p.red, 0.2), icon: p.red, text: p.fg },
    examples: {
      buttonBg: rgba(p.accent, 0.1),
      buttonColor: p.accent,
      buttonText: p.fg,
      buttonIconColor: p.fg,
      border: p.overlay,
      urlBar: { border: p.surface, bg: p.bgAlt },
      table: { thead: { bg: p.bgAlt, color: p.fgMuted } },
      checkbox: { color: p.bg }
    },
    app: {
      collection: {
        toolbar: {
          environmentSelector: {
            bg: p.bg,
            border: p.surface,
            icon: p.accent,
            text: p.fg,
            caret: p.fgMuted,
            separator: p.surface,
            hoverBg: p.bg,
            hoverBorder: p.overlay,
            noEnvironment: { text: p.fgMuted, bg: p.bg, border: p.surface, hoverBg: p.bg, hoverBorder: p.overlay }
          },
          sandboxMode: {
            safeMode: { bg: rgba(p.green, 0.12), color: p.green },
            developerMode: { bg: rgba(p.yellow, 0.12), color: p.yellow }
          }
        }
      }
    }
  };

  for (const [path, value] of Object.entries(overrides)) {
    set(theme, path, value);
  }
  return theme;
};

// A file carries either the palette to derive from, or a complete theme of the schema.
export const deriveThemeFile = (file) => file.theme || deriveTheme({ mode: file.mode, palette: file.palette, overrides: file.overrides });
