import { getLuminance, mix, parseToRgb } from 'polished';
import jsyaml from 'js-yaml';
import { Validator } from 'jsonschema';
import { PALETTE_KEYS } from 'themes/derive';
import themeSchema from 'themes/schema';

/**
 * Turns theme files from other tools into RestLab's own format (`restlab-theme.json`): a name, a mode and the
 * 16 palette colours `deriveTheme` builds a whole theme from. Only colours are read; nothing in a file runs.
 * A file may instead carry a complete `theme` of the app's schema, as the themes RestLab used to ship do.
 */

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const OVERRIDE_PATH = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;
const OVERRIDE_COLOR = /^(?:#[0-9a-f]{3,8}|rgba?\(\s*[\d.\s,%]+\)|transparent)$/i;
const MAX_NAME_LENGTH = 60;
// Theme values end up in CSS. None of these belongs in a colour, a size or a font name, and each could make a
// stylesheet fetch something or break out of the declaration it is in.
const UNSAFE_CSS_VALUE = /url\s*\(|image-set\s*\(|@import|expression\s*\(|[;{}\\<>]/i;

const unsafeThemeValues = (value, path = 'theme') => {
  if (typeof value === 'string') return UNSAFE_CSS_VALUE.test(value) ? [path] : [];
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => unsafeThemeValues(child, `${path}.${key}`));
  }
  return [];
};

export class ThemeImportError extends Error {}

const toHex = (value) => {
  if (typeof value !== 'string') return null;
  const color = value.trim();
  const withHash = color.startsWith('#') ? color : `#${color}`;
  if (HEX_COLOR.test(withHash)) return withHash.toLowerCase();
  // #rrggbbaa: the alpha is dropped, a theme colour is opaque.
  if (/^#[0-9a-f]{8}$/i.test(withHash)) return withHash.slice(0, 7).toLowerCase();
  return null;
};

const rgbToHex = (color) => {
  const { red, green, blue } = parseToRgb(color);
  return `#${[red, green, blue].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
};

const modeOf = (background) => (getLuminance(background) < 0.4 ? 'dark' : 'light');

// The colours a source does not name are worked out from the ones it does.
const completePalette = (colors) => {
  const { bg, fg } = colors;
  const towardsFg = (amount) => mix(amount, fg, bg);
  const palette = {
    bgAlt: mix(0.12, modeOf(bg) === 'dark' ? '#000000' : '#ffffff', bg),
    surface: towardsFg(0.08),
    overlay: towardsFg(0.16),
    fgMuted: towardsFg(0.62),
    accent: colors.blue,
    accentAlt: colors.accent || colors.blue,
    orange: colors.red && colors.yellow ? mix(0.5, colors.red, colors.yellow) : undefined,
    pink: colors.purple,
    ...Object.fromEntries(Object.entries(colors).filter(([, value]) => value))
  };
  const missing = PALETTE_KEYS.filter((key) => !palette[key]);
  if (missing.length) {
    throw new ThemeImportError(`The file does not name these colours: ${missing.join(', ')}`);
  }
  return Object.fromEntries(PALETTE_KEYS.map((key) => [key, toHex(palette[key]) || rgbToHex(palette[key])]));
};

const baseName = (fileName) => fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();

const cleanName = (name, fallback) => {
  const text = typeof name === 'string' && name.trim() ? name.trim() : fallback;
  return text.slice(0, MAX_NAME_LENGTH);
};

/** The problems that keep a `restlab-theme.json` from being used; empty when it can be. */
export const validateThemeFile = (file) => {
  if (!file || typeof file !== 'object' || Array.isArray(file)) return ['The theme is not a JSON object.'];
  const problems = [];
  if (typeof file.name !== 'string' || !file.name.trim() || file.name.length > MAX_NAME_LENGTH) {
    problems.push(`name must be text of 1 to ${MAX_NAME_LENGTH} characters.`);
  }
  if (!['light', 'dark'].includes(file.mode)) problems.push('mode must be "light" or "dark".');
  if (file.theme !== undefined) {
    const result = new Validator().validate(file.theme, themeSchema);
    if (!result.valid) problems.push(`theme does not match the app's theme schema (${result.errors[0].stack}).`);
    unsafeThemeValues(file.theme).forEach((path) => problems.push(`${path} is not a value a theme can hold.`));
  } else if (!file.palette || typeof file.palette !== 'object') {
    problems.push('palette is missing.');
  } else {
    PALETTE_KEYS.forEach((key) => {
      if (!HEX_COLOR.test(file.palette[key] || '')) problems.push(`palette.${key} must be a colour such as #1e1e2e.`);
    });
  }
  if (file.overrides !== undefined) {
    if (!file.overrides || typeof file.overrides !== 'object' || Array.isArray(file.overrides)) {
      problems.push('overrides must be an object.');
    } else {
      Object.entries(file.overrides).forEach(([path, value]) => {
        if (!OVERRIDE_PATH.test(path) || typeof value !== 'string' || !OVERRIDE_COLOR.test(value.trim())) {
          problems.push(`overrides.${path} must be a colour.`);
        }
      });
    }
  }
  ['author', 'license', 'source'].forEach((key) => {
    if (file[key] !== undefined && typeof file[key] !== 'string') problems.push(`${key} must be text.`);
  });
  return problems;
};

/** Keeps only the fields RestLab reads, so a saved theme carries nothing else from the file it came from. */
const toThemeFile = ({ name, author, license, source, mode, palette, overrides, theme }) => {
  const file = theme ? { name, mode, theme } : { name, mode, palette };
  if (author) file.author = author;
  if (license) file.license = license;
  if (source) file.source = source;
  if (overrides && Object.keys(overrides).length) file.overrides = overrides;
  return file;
};

export const fromRestlabTheme = (text) => {
  let file;
  try {
    file = JSON.parse(text);
  } catch (error) {
    throw new ThemeImportError('The file is not valid JSON.');
  }
  const problems = validateThemeFile(file);
  if (problems.length) throw new ThemeImportError(problems.join(' '));
  return toThemeFile(file);
};

// VS Code themes are JSON with comments and trailing commas.
const parseJsonc = (text) => JSON.parse(
  text
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (match, string) => string || '')
    .replace(/,(\s*[}\]])/g, '$1')
);

export const fromVsCodeTheme = (text, fileName) => {
  let theme;
  try {
    theme = parseJsonc(text);
  } catch (error) {
    throw new ThemeImportError('The file is not valid JSON.');
  }
  const colors = theme?.colors;
  if (!colors || typeof colors !== 'object') throw new ThemeImportError('The file has no "colors" section of a VS Code theme.');
  const pick = (...keys) => keys.map((key) => toHex(colors[key])).find(Boolean);

  const bg = pick('editor.background', 'sideBar.background');
  const fg = pick('editor.foreground', 'foreground');
  if (!bg || !fg) throw new ThemeImportError('The theme does not name its editor background and text colours.');
  const accent = pick('focusBorder', 'button.background', 'textLink.foreground', 'activityBarBadge.background');

  const palette = completePalette({
    bg,
    fg,
    bgAlt: pick('sideBar.background', 'activityBar.background'),
    surface: pick('editorWidget.background', 'dropdown.background', 'input.background'),
    fgMuted: pick('descriptionForeground', 'editorLineNumber.foreground'),
    accent,
    accentAlt: pick('textLink.activeForeground', 'textLink.foreground'),
    red: pick('terminal.ansiRed', 'errorForeground', 'editorError.foreground'),
    yellow: pick('terminal.ansiYellow', 'editorWarning.foreground'),
    green: pick('terminal.ansiGreen', 'gitDecoration.addedResourceForeground'),
    cyan: pick('terminal.ansiCyan'),
    blue: pick('terminal.ansiBlue', 'editorInfo.foreground'),
    purple: pick('terminal.ansiMagenta'),
    pink: pick('terminal.ansiBrightMagenta')
  });
  const type = String(theme.type || '').toLowerCase();
  return toThemeFile({
    name: cleanName(theme.name, baseName(fileName)),
    author: typeof theme.author === 'string' ? theme.author : undefined,
    mode: type === 'light' || type === 'dark' ? type : modeOf(palette.bg),
    palette
  });
};

// base16 and base24 schemes, in the classic flat layout or the newer one with a `palette` section.
export const fromBase16Scheme = (text, fileName) => {
  let scheme;
  try {
    scheme = jsyaml.load(text, { schema: jsyaml.FAILSAFE_SCHEMA });
  } catch (error) {
    throw new ThemeImportError('The file is not valid YAML.');
  }
  const colors = scheme?.palette && typeof scheme.palette === 'object' ? scheme.palette : scheme;
  const base = (code) => toHex(colors?.[`base${code}`]);
  if (!base('00') || !base('05') || !base('0D')) throw new ThemeImportError('The file is not a base16 scheme.');

  const palette = completePalette({
    bg: base('00'),
    surface: base('01'),
    overlay: base('02'),
    fgMuted: base('04'),
    fg: base('05'),
    red: base('08'),
    orange: base('09'),
    yellow: base('0A'),
    green: base('0B'),
    cyan: base('0C'),
    blue: base('0D'),
    purple: base('0E'),
    pink: base('0F'),
    accent: base('0D'),
    accentAlt: base('0E')
  });
  const variant = String(scheme.variant || '').toLowerCase();
  return toThemeFile({
    name: cleanName(scheme.name || scheme.scheme, baseName(fileName)),
    author: typeof scheme.author === 'string' ? scheme.author : undefined,
    mode: variant === 'light' || variant === 'dark' ? variant : modeOf(palette.bg),
    palette
  });
};

// An Omarchy theme names its colours in `colors.toml`: background, foreground, accent and the 16 terminal colours.
export const fromOmarchyColors = (text, folderName) => {
  const values = {};
  text.split(/\r\n|\r|\n/).forEach((line) => {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*["']([^"']+)["']/);
    if (match) values[match[1]] = toHex(match[2]);
  });
  if (!values.background || !values.foreground) {
    throw new ThemeImportError('colors.toml does not name a background and a foreground.');
  }
  const palette = completePalette({
    bg: values.background,
    fg: values.foreground,
    surface: values.color0 !== values.background ? values.color0 : undefined,
    accent: values.accent || values.color4,
    accentAlt: values.color12,
    red: values.color1,
    green: values.color2,
    yellow: values.color3,
    blue: values.color4,
    purple: values.color5,
    cyan: values.color6,
    pink: values.color13
  });
  return toThemeFile({
    name: cleanName(baseName(folderName).replace(/\b\w/g, (c) => c.toUpperCase()), 'Omarchy'),
    source: 'Omarchy',
    mode: modeOf(palette.bg),
    palette
  });
};

/** Reads a theme file by what it is: RestLab's own JSON, a VS Code theme, or a base16 scheme. */
export const importThemeFile = ({ fileName, content }) => {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return fromBase16Scheme(content, fileName);
  if (lower.endsWith('.toml')) return fromOmarchyColors(content, 'Omarchy');
  let json = null;
  try {
    json = JSON.parse(content);
  } catch (error) {
    // Not plain JSON: a VS Code theme with comments, read below.
  }
  if (json && (json.palette || json.theme)) return fromRestlabTheme(content);
  return fromVsCodeTheme(content, fileName);
};

/** A file-name-safe id for a theme, different from every id in `takenIds`. */
export const themeIdFor = (name, takenIds) => {
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'theme';
  let id = slug;
  for (let n = 2; takenIds.has(id); n += 1) id = `${slug}-${n}`;
  return id;
};
