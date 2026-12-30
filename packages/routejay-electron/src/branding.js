// The product identity used by the main process. The renderer keeps its own copy of the name in
// routejay-app/src/utils/branding; keep APP_NAME in sync.
const APP_NAME = 'Routejay';

// Keep in sync with routejay-app/src/utils/branding and, for DOCS_URL, the CLI help in routejay-cli/src/constants.js.
const REPOSITORY_URL = 'https://github.com/diegobarreramilla/routejay-pb';
const DOCS_URL = `${REPOSITORY_URL}/tree/main/docs/guide`;

// Routejay's mark: the same drawing as BrandLogo in routejay-app.
const logoMarkSvg = (width) => `<svg width="${width}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">`
  + '<clipPath id="tile"><rect width="100" height="100" rx="23"/></clipPath><g clip-path="url(#tile)">'
  + '<rect width="100" height="100" fill="#0C0D10"/>'
  + '<path fill="#DB7C18" d="M8.5 10.5 52 20.5 69 38.5 93 51 73 62.5 62 80 67.5 101H17L30.5 76 36.5 46Z"/>'
  + '<path fill="#FFC46B" d="M8 10 52 20 45 32Z"/>'
  + '<path fill="#E58A22" d="M8 10 45 32 36 46Z"/>'
  + '<path fill="#F59A2E" d="M52 20 69 38 36 46Z"/>'
  + '<path fill="#FFB14A" d="M69 38 94 51 58 56Z"/>'
  + '<path fill="#DB7C18" d="M36 46 69 38 58 56 30 76Z"/>'
  + '<path fill="#B9640F" d="M94 51 73 63 58 56Z"/>'
  + '<path fill="#B9640F" d="M58 56 73 63 62 80 68 102 44 102Z"/>'
  + '<path fill="#8A4508" d="M58 56 30 76 16 102 44 102Z"/>'
  + '</g></svg>';

module.exports = { APP_NAME, REPOSITORY_URL, DOCS_URL, logoMarkSvg };
