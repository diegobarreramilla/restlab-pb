import light from './light/light';
import { gruvboxDarkMedium } from './dark/gruvbox';
import dark from './dark/dark';
import catppuccinMocha from './dark/catppuccin-mocha';
import nord from './dark/nord';
import dracula from './dark/dracula';
import { deriveThemeFile } from './derive';
import grafito from './routejay/grafito.json';
import papel from './routejay/papel.json';

// The themes that ship with the app. The others it used to ship are in themes/retired and in the theme catalog.
const themes = {
  light,
  dark,
  'grafito': deriveThemeFile(grafito),
  'papel': deriveThemeFile(papel),
  'catppuccin-mocha': catppuccinMocha,
  'gruvbox-dark-medium': gruvboxDarkMedium,
  nord,
  dracula
};

// Theme metadata for UI display
export const themeRegistry = {
  'grafito': { id: 'grafito', name: grafito.name, mode: grafito.mode },
  'papel': { id: 'papel', name: papel.name, mode: papel.mode },
  'light': { id: 'light', name: 'Light', mode: 'light' },
  'dark': { id: 'dark', name: 'Dark', mode: 'dark' },
  'catppuccin-mocha': { id: 'catppuccin-mocha', name: 'Catppuccin Mocha', mode: 'dark' },
  'gruvbox-dark-medium': { id: 'gruvbox-dark-medium', name: 'Gruvbox Dark Medium', mode: 'dark' },
  'nord': { id: 'nord', name: 'Nord', mode: 'dark' },
  'dracula': { id: 'dracula', name: 'Dracula', mode: 'dark' }
};

// Ids of the themes the app no longer ships; someone who had one selected gets it installed as their own theme.
export const RETIRED_THEME_IDS = [
  'light-monochrome', 'light-pastel', 'catppuccin-latte', 'gruvbox-light-soft', 'gruvbox-light-medium',
  'gruvbox-light-hard', 'vscode-light', 'cyberdream-light', 'dark-monochrome', 'dark-pastel', 'catppuccin-frappe',
  'catppuccin-macchiato', 'gruvbox-dark-soft', 'gruvbox-dark-hard', 'vscode-dark', 'cyberdream-dark'
];

export const getLightThemes = () => Object.values(themeRegistry).filter((t) => t.mode === 'light');
export const getDarkThemes = () => Object.values(themeRegistry).filter((t) => t.mode === 'dark');

export default themes;
