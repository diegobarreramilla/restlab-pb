const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, dialog, ipcMain } = require('electron');
const { REPOSITORY_URL } = require('../branding');
const { preferencesUtil } = require('../store/preferences');
const { t } = require('../i18n');

/**
 * Themes the user added, one `routejay-theme.json` each in `<userData>/themes/<id>.json`. The renderer turns
 * other formats into that one and validates it; this side only reads and writes the files, reads a file the
 * user picks to import, and downloads the theme catalog when the user opens it. That download is the only
 * network call here, it is listed in docs/privacy/network-inventory.md, and strict network mode refuses it.
 */

const THEME_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const MAX_THEME_FILE_BYTES = 1024 * 1024;
const OMARCHY_THEMES_DIRECTORIES = [
  path.join(os.homedir(), '.config', 'omarchy', 'themes'),
  path.join(os.homedir(), '.local', 'share', 'omarchy', 'themes')
];

// The catalog is the themes-catalog folder of Routejay's repository, reviewed like any other change.
const CATALOG_URL = `${REPOSITORY_URL.replace('https://github.com/', 'https://raw.githubusercontent.com/')}/main/themes-catalog/`;
const CATALOG_FILE = /^[a-z0-9][a-z0-9-]{0,59}\.json$/;
const CATALOG_TIMEOUT_MS = 15000;

const themesDirectory = () => path.join(app.getPath('userData'), 'themes');

const assertThemeId = (id) => {
  if (typeof id !== 'string' || !THEME_ID.test(id)) {
    throw new Error(t('ERRORS.A_THEME_ID_IS_LOWERCASE_LETTERS_DIGITS_AND'));
  }
};

const readSmallTextFile = (filePath) => {
  if (fs.statSync(filePath).size > MAX_THEME_FILE_BYTES) {
    throw new Error('THEME_TOO_LARGE');
  }
  return fs.readFileSync(filePath, 'utf8');
};

const listUserThemes = (directory) => {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory)
    .filter((name) => name.endsWith('.json') && THEME_ID.test(name.slice(0, -5)))
    .flatMap((name) => {
      try {
        return [{ id: name.slice(0, -5), file: JSON.parse(readSmallTextFile(path.join(directory, name))) }];
      } catch (error) {
        return [];
      }
    });
};

const saveUserTheme = (directory, id, file) => {
  assertThemeId(id);
  if (!file || typeof file !== 'object' || Array.isArray(file)) {
    throw new Error(t('ERRORS.A_THEME_IS_A_JSON_OBJECT'));
  }
  const text = `${JSON.stringify(file, null, 2)}\n`;
  if (Buffer.byteLength(text) > MAX_THEME_FILE_BYTES) {
    throw new Error('THEME_TOO_LARGE');
  }
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, `${id}.json`), text);
  return id;
};

const deleteUserTheme = (directory, id) => {
  assertThemeId(id);
  fs.rmSync(path.join(directory, `${id}.json`), { force: true, maxRetries: 3, retryDelay: 100 });
};

const readPickedThemeFile = (filePath) => ({ fileName: path.basename(filePath), content: readSmallTextFile(filePath) });

const readOmarchyThemeFolder = (folderPath) => {
  const colorsPath = path.join(folderPath, 'colors.toml');
  if (!fs.existsSync(colorsPath)) {
    throw new Error('NOT_AN_OMARCHY_THEME');
  }
  return { folderName: path.basename(folderPath), content: readSmallTextFile(colorsPath) };
};

const tooLarge = () => new Error('CATALOG_TOO_LARGE');

// Stops reading as soon as the body passes the limit, so a hostile answer is never buffered whole.
const readCappedBody = async (response) => {
  if (Number(response.headers.get('content-length')) > MAX_THEME_FILE_BYTES) {
    throw tooLarge();
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_THEME_FILE_BYTES) {
      throw tooLarge();
    }
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
};

const fetchCatalogJson = async (fileName, { fetchImpl = fetch, isStrictNetworkEnabled } = {}) => {
  if (isStrictNetworkEnabled()) {
    throw new Error('STRICT_NETWORK');
  }
  if (!CATALOG_FILE.test(fileName)) {
    throw new Error(t('ERRORS.NOT_A_FILE_OF_THE_THEME_CATALOG'));
  }
  const response = await fetchImpl(`${CATALOG_URL}${fileName}`, {
    signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS),
    redirect: 'error'
  });
  if (!response.ok) {
    throw new Error(`CATALOG_UNAVAILABLE (${response.status})`);
  }
  return JSON.parse(await readCappedBody(response));
};

const HEX_COLOR = /^#[0-9a-f]{3,8}$/i;

// The preview colours go into inline styles, so only plain hex colours pass.
const swatchColors = (colors) => Object.fromEntries(['bg', 'fg', 'accent']
  .filter((key) => typeof colors?.[key] === 'string' && HEX_COLOR.test(colors[key]))
  .map((key) => [key, colors[key]]));

// The entries of the catalog's index that name a theme file the catalog can serve.
const fetchCatalogIndex = async (options) => {
  const index = await fetchCatalogJson('index.json', options);
  if (!index || index.version !== 1 || !Array.isArray(index.themes)) {
    throw new Error('CATALOG_UNSUPPORTED');
  }
  return index.themes
    .filter((entry) => entry
      && typeof entry.name === 'string'
      && ['light', 'dark'].includes(entry.mode)
      && typeof entry.file === 'string'
      && CATALOG_FILE.test(entry.file)
      && THEME_ID.test(entry.id))
    .map((entry) => ({
      ...Object.fromEntries(['id', 'name', 'mode', 'file', 'author', 'license', 'source']
        .filter((key) => typeof entry[key] === 'string')
        .map((key) => [key, entry[key]])),
      colors: swatchColors(entry.colors)
    }));
};

const registerThemesIpc = (mainWindow) => {
  const catalogOptions = { isStrictNetworkEnabled: () => preferencesUtil.isStrictNetworkEnabled() };

  ipcMain.handle('renderer:themes:catalog', () => fetchCatalogIndex(catalogOptions));

  ipcMain.handle('renderer:themes:catalog-theme', (event, fileName) => fetchCatalogJson(fileName, catalogOptions));

  ipcMain.handle('renderer:themes:list', () => listUserThemes(themesDirectory()));

  ipcMain.handle('renderer:themes:save', (event, id, file) => saveUserTheme(themesDirectory(), id, file));

  ipcMain.handle('renderer:themes:delete', (event, id) => deleteUserTheme(themesDirectory(), id));

  ipcMain.handle('renderer:themes:pick-file', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [{ name: t('DIALOG.THEMES'), extensions: ['json', 'yaml', 'yml', 'toml'] }]
    });
    return canceled || !filePaths.length ? null : readPickedThemeFile(filePaths[0]);
  });

  ipcMain.handle('renderer:themes:pick-omarchy-folder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      properties: ['openDirectory'],
      defaultPath: OMARCHY_THEMES_DIRECTORIES.find((directory) => fs.existsSync(directory))
    });
    return canceled || !filePaths.length ? null : readOmarchyThemeFolder(filePaths[0]);
  });
};

module.exports = registerThemesIpc;
module.exports.listUserThemes = listUserThemes;
module.exports.saveUserTheme = saveUserTheme;
module.exports.deleteUserTheme = deleteUserTheme;
module.exports.readOmarchyThemeFolder = readOmarchyThemeFolder;
module.exports.fetchCatalogIndex = fetchCatalogIndex;
module.exports.fetchCatalogJson = fetchCatalogJson;
module.exports.CATALOG_URL = CATALOG_URL;
