const fs = require('fs');
const os = require('os');
const path = require('path');
const { app, dialog, ipcMain } = require('electron');

/**
 * Themes the user added, one `restlab-theme.json` each in `<userData>/themes/<id>.json`. The renderer turns
 * other formats into that one and validates it; this side only reads and writes the files, and reads a file the
 * user picks to import. Nothing here reaches the network.
 */

const THEME_ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const MAX_THEME_FILE_BYTES = 1024 * 1024;
const OMARCHY_THEMES_DIRECTORIES = [
  path.join(os.homedir(), '.config', 'omarchy', 'themes'),
  path.join(os.homedir(), '.local', 'share', 'omarchy', 'themes')
];

const themesDirectory = () => path.join(app.getPath('userData'), 'themes');

const assertThemeId = (id) => {
  if (typeof id !== 'string' || !THEME_ID.test(id)) {
    throw new Error('A theme id is lowercase letters, digits and dashes.');
  }
};

const readSmallTextFile = (filePath) => {
  if (fs.statSync(filePath).size > MAX_THEME_FILE_BYTES) {
    throw new Error('The theme file is larger than 1 MB.');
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
    throw new Error('A theme is a JSON object.');
  }
  const text = `${JSON.stringify(file, null, 2)}\n`;
  if (Buffer.byteLength(text) > MAX_THEME_FILE_BYTES) {
    throw new Error('The theme is larger than 1 MB.');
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
    throw new Error('The folder has no colors.toml, so it is not an Omarchy theme.');
  }
  return { folderName: path.basename(folderPath), content: readSmallTextFile(colorsPath) };
};

const registerThemesIpc = (mainWindow) => {
  ipcMain.handle('renderer:themes:list', () => listUserThemes(themesDirectory()));

  ipcMain.handle('renderer:themes:save', (event, id, file) => saveUserTheme(themesDirectory(), id, file));

  ipcMain.handle('renderer:themes:delete', (event, id) => deleteUserTheme(themesDirectory(), id));

  ipcMain.handle('renderer:themes:pick-file', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      properties: ['openFile'],
      filters: [{ name: 'Themes', extensions: ['json', 'yaml', 'yml', 'toml'] }]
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
