// The product identity used by the main process. The renderer keeps its own copy of the name in
// routejay-app/src/utils/branding; keep APP_NAME in sync.
const APP_NAME = 'Routejay';

// Keep in sync with routejay-app/src/utils/branding and, for DOCS_URL, the CLI help in routejay-cli/src/constants.js.
const REPOSITORY_URL = 'https://github.com/diegobarreramilla/routejay-pb';
const DOCS_URL = `${REPOSITORY_URL}/tree/main/docs/guide`;

// Routejay's mark: the same drawing as BrandLogo in routejay-app, with the brand's fixed colors.
const R_PATH = 'M36.56 54.44V46.31H49.08Q52.92 46.31 55.03 44.34Q57.14 42.38 57.14 38.92Q57.14 35.75 55.06 33.64Q52.98 31.53 49.14 31.53H36.56V23H50.04Q55.26 23 59.22 25.05Q63.17 27.09 65.37 30.63Q67.57 34.18 67.57 38.75Q67.57 43.49 65.36 47Q63.15 50.52 59.16 52.48Q55.17 54.44 49.85 54.44ZM28.9 77V23H39.36V77ZM58.39 77 40.55 53.65 50.17 50.65 71.1 77Z';
const logoMarkSvg = (width) => `<svg width="${width}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">`
  + '<rect width="100" height="100" rx="28" fill="#111318"/>'
  + `<path transform="translate(2.5 2.5)" d="${R_PATH}" fill="#4F46E5"/>`
  + `<path transform="translate(-2 -2)" d="${R_PATH}" fill="#FFFFFF"/>`
  + '</svg>';

module.exports = { APP_NAME, REPOSITORY_URL, DOCS_URL, logoMarkSvg };
