import themeSchema from 'themes/schema';
import { Validator } from 'jsonschema';
import { deriveThemeFile } from 'themes/derive';
import {
  ThemeImportError,
  fromBase16Scheme,
  fromOmarchyColors,
  fromRoutejayTheme,
  fromVsCodeTheme,
  importThemeFile,
  themeIdFor,
  validateThemeFile
} from './index';

const expectUsable = (file) => {
  expect(validateThemeFile(file)).toEqual([]);
  expect(new Validator().validate(deriveThemeFile(file), themeSchema).valid).toBe(true);
};

const OMARCHY_TOKYO_NIGHT = `accent = "#7aa2f7"
cursor = "#c0caf5"
foreground = "#a9b1d6"
background = "#1a1b26"
selection_foreground = "#c0caf5"
selection_background = "#7aa2f7"
color0 = "#32344a"
color1 = "#f7768e"
color2 = "#9ece6a"
color3 = "#e0af68"
color4 = "#7aa2f7"
color5 = "#ad8ee6"
color6 = "#449dab"
color7 = "#787c99"
color8 = "#444b6a"
color9 = "#ff7a93"
color10 = "#b9f27c"
color11 = "#ff9e64"
color12 = "#7da6ff"
color13 = "#bb9af7"
color14 = "#0db9d7"
color15 = "#acb0d0"
`;

describe('importing themes', () => {
  it('reads an Omarchy colors.toml', () => {
    const file = fromOmarchyColors(OMARCHY_TOKYO_NIGHT, 'tokyo-night');
    expect(file).toMatchObject({ name: 'Tokyo Night', mode: 'dark', source: 'Omarchy' });
    expect(file.palette).toMatchObject({ bg: '#1a1b26', fg: '#a9b1d6', accent: '#7aa2f7', red: '#f7768e', pink: '#bb9af7' });
    expectUsable(file);
  });

  it('reads a base16 scheme in the classic and the newer layout', () => {
    const classic = `scheme: "Ocean"
author: "Chris Kempson"
base00: "2b303b"
base01: "343d46"
base02: "4f5b66"
base03: "65737e"
base04: "a7adba"
base05: "c0c5ce"
base06: "dfe1e8"
base07: "eff1f5"
base08: "bf616a"
base09: "d08770"
base0A: "ebcb8b"
base0B: "a3be8c"
base0C: "96b5b4"
base0D: "8fa1b3"
base0E: "b48ead"
base0F: "ab7967"
`;
    const file = fromBase16Scheme(classic, 'ocean.yaml');
    expect(file).toMatchObject({ name: 'Ocean', author: 'Chris Kempson', mode: 'dark' });
    expect(file.palette).toMatchObject({ bg: '#2b303b', fg: '#c0c5ce', orange: '#d08770', accent: '#8fa1b3' });
    expectUsable(file);

    const newer = `system: "base16"
name: "Paper"
variant: "light"
palette:
${classic.split('\n').filter((line) => line.startsWith('base')).map((line) => `  ${line}`).join('\n')}
`;
    expect(fromBase16Scheme(newer, 'paper.yaml')).toMatchObject({ name: 'Paper', mode: 'light' });
  });

  it('reads a VS Code colour theme, comments and all', () => {
    const vscode = `{
      // A small theme
      "name": "Night",
      "type": "dark",
      "colors": {
        "editor.background": "#011627",
        "editor.foreground": "#d6deeb",
        "focusBorder": "#122d42ff",
        "terminal.ansiRed": "#ef5350",
        "terminal.ansiGreen": "#22da6e",
        "terminal.ansiYellow": "#addb67",
        "terminal.ansiBlue": "#82aaff",
        "terminal.ansiMagenta": "#c792ea",
        "terminal.ansiCyan": "#21c7a8",
      },
    }`;
    const file = fromVsCodeTheme(vscode, 'night-color-theme.json');
    expect(file).toMatchObject({ name: 'Night', mode: 'dark' });
    expect(file.palette).toMatchObject({ bg: '#011627', accent: '#122d42', purple: '#c792ea', pink: '#c792ea' });
    expectUsable(file);
  });

  it('keeps only the fields Routejay reads from its own format', () => {
    const own = fromOmarchyColors(OMARCHY_TOKYO_NIGHT, 'tokyo-night');
    const text = JSON.stringify({ ...own, license: 'MIT', script: 'alert(1)', overrides: { 'requestMethods.get': '#50fa7b' } });
    const file = fromRoutejayTheme(text);
    expect(file.script).toBeUndefined();
    expect(file).toMatchObject({ license: 'MIT', overrides: { 'requestMethods.get': '#50fa7b' } });
  });

  it('refuses what it cannot use, saying why', () => {
    expect(() => fromRoutejayTheme('{"name": "X", "mode": "dark", "palette": {}}')).toThrow(/palette\.bg/);
    expect(() => fromRoutejayTheme(JSON.stringify({
      ...fromOmarchyColors(OMARCHY_TOKYO_NIGHT, 'x'), overrides: { 'a.b': 'url(http://x)' }
    }))).toThrow(/overrides\.a\.b/);
    expect(() => fromVsCodeTheme('{"tokenColors": []}', 'x.json')).toThrow(ThemeImportError);
    expect(() => fromBase16Scheme('name: nothing', 'x.yaml')).toThrow(ThemeImportError);
    expect(() => fromOmarchyColors('accent = "#ffffff"', 'x')).toThrow(ThemeImportError);
  });

  it('tells the formats apart by the file', () => {
    expect(importThemeFile({ fileName: 'colors.toml', content: OMARCHY_TOKYO_NIGHT }).palette.bg).toBe('#1a1b26');
    const own = JSON.stringify(fromOmarchyColors(OMARCHY_TOKYO_NIGHT, 'tokyo-night'));
    expect(importThemeFile({ fileName: 'mine.routejay-theme.json', content: own }).name).toBe('Tokyo Night');
  });

  it('gives each theme an id no other theme has', () => {
    expect(themeIdFor('Tokyo Night', new Set(['dark']))).toBe('tokyo-night');
    expect(themeIdFor('Dark', new Set(['dark', 'dark-2']))).toBe('dark-3');
    expect(themeIdFor('???', new Set())).toBe('theme');
  });
});

describe('themes that carry a complete theme', () => {
  const { retiredThemeFile } = jest.requireActual('themes/retired');

  it('accepts a retired built-in theme as it is', () => {
    const file = fromRoutejayTheme(JSON.stringify(retiredThemeFile('catppuccin-latte')));
    expect(file).toMatchObject({ name: 'Catppuccin Latte', mode: 'light', license: 'MIT' });
    expect(deriveThemeFile(file)).toEqual(file.theme);
  });

  it('refuses values that would make the stylesheet fetch something', () => {
    const file = retiredThemeFile('catppuccin-latte');
    const hostile = { ...file, theme: { ...file.theme, bg: 'url(https://example.com/track.png)' } };
    expect(validateThemeFile(hostile)).toContain('theme.bg is not a value a theme can hold.');
    const breakout = { ...file, theme: { ...file.theme, text: 'red} body{background:red' } };
    expect(validateThemeFile(breakout)).toContain('theme.text is not a value a theme can hold.');
  });
  it('refuses colours the app cannot compute with, which would leave it blank', () => {
    const file = retiredThemeFile('catppuccin-latte');
    const unreadable = (theme) => validateThemeFile({ ...file, theme }).some((problem) => problem.includes('colours the app can read'));
    expect(unreadable({ ...file.theme, bg: 'var(--x)' })).toBe(true);
    expect(unreadable({ ...file.theme, request: { ...file.theme.request, methods: { ...file.theme.request.methods, get: '#12345' } } })).toBe(true);
    expect(unreadable(file.theme)).toBe(false);
  });
});

describe('palette themes with overrides', () => {
  it('refuses an override the app cannot compute with on a signal colour', () => {
    const file = fromOmarchyColors(OMARCHY_TOKYO_NIGHT, 'tokyo-night');
    expect(validateThemeFile({ ...file, overrides: { 'request.methods.get': '#12345' } }).join(' ')).toMatch(/colours the app can read/);
    expect(validateThemeFile({ ...file, overrides: { 'statusBar.color': 'rgb(1,2)' } }).join(' ')).toMatch(/colours the app can read/);
    expect(validateThemeFile({ ...file, overrides: { 'request.methods.get': '#d20f39' } })).toEqual([]);
  });
});
