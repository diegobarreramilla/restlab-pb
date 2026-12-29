import lightMonochrome from '../light/light-monochrome';
import lightPastel from '../light/light-pastel';
import catppuccinLatte from '../light/catppuccin-latte';
import { gruvboxLightSoft, gruvboxLightMedium, gruvboxLightHard } from '../light/gruvbox';
import vscodeLight from '../light/vscode';
import cyberdreamLight from '../light/cyberdream-light';
import darkMonochrome from '../dark/dark-monochrome';
import darkPastel from '../dark/dark-pastel';
import catppuccinFrappe from '../dark/catppuccin-frappe';
import catppuccinMacchiato from '../dark/catppuccin-macchiato';
import { gruvboxDarkSoft, gruvboxDarkHard } from '../dark/gruvbox';
import vscodeDark from '../dark/vscode';
import cyberdreamDark from '../dark/cyberdream-dark';

/**
 * Themes the app shipped before it kept only a few built in. Loaded only for someone who still has one selected,
 * to install it as their own theme, and kept in the theme catalog for anyone else.
 */
const retired = (name, mode, theme) => ({ name, mode, theme });

export const retiredThemes = {
  'light-monochrome': retired('Light Monochrome', 'light', lightMonochrome),
  'light-pastel': retired('Light Pastel', 'light', lightPastel),
  'catppuccin-latte': retired('Catppuccin Latte', 'light', catppuccinLatte),
  'gruvbox-light-soft': retired('Gruvbox Light Soft', 'light', gruvboxLightSoft),
  'gruvbox-light-medium': retired('Gruvbox Light Medium', 'light', gruvboxLightMedium),
  'gruvbox-light-hard': retired('Gruvbox Light Hard', 'light', gruvboxLightHard),
  'vscode-light': retired('VS Code Light', 'light', vscodeLight),
  'cyberdream-light': retired('Cyberdream Light', 'light', cyberdreamLight),
  'dark-monochrome': retired('Dark Monochrome', 'dark', darkMonochrome),
  'dark-pastel': retired('Dark Pastel', 'dark', darkPastel),
  'catppuccin-frappe': retired('Catppuccin Frappé', 'dark', catppuccinFrappe),
  'catppuccin-macchiato': retired('Catppuccin Macchiato', 'dark', catppuccinMacchiato),
  'gruvbox-dark-soft': retired('Gruvbox Dark Soft', 'dark', gruvboxDarkSoft),
  'gruvbox-dark-hard': retired('Gruvbox Dark Hard', 'dark', gruvboxDarkHard),
  'vscode-dark': retired('VS Code Dark', 'dark', vscodeDark),
  'cyberdream-dark': retired('Cyberdream Dark', 'dark', cyberdreamDark)
};

/** A retired theme as a full-theme `routejay-theme.json`, ready to be saved as the user's own. */
export const retiredThemeFile = (id) => {
  const { name, mode, theme } = retiredThemes[id];
  return { name, mode, license: 'MIT', source: 'Built into Routejay until 2026-12', theme };
};
