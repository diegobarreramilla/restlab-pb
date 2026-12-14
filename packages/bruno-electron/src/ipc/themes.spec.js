const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

jest.mock('electron', () => ({
  app: { getPath: jest.fn() },
  dialog: { showOpenDialog: jest.fn() },
  ipcMain: { handle: jest.fn() }
}));

const { listUserThemes, saveUserTheme, deleteUserTheme, readOmarchyThemeFolder } = require('./themes');

const theme = { name: 'Tokyo Night', mode: 'dark', palette: { bg: '#1a1b26' } };

describe('user themes on disk', () => {
  let directory;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'restlab-themes-'));
  });

  afterEach(() => {
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  it('saves a theme as JSON and lists it back, skipping files it cannot read', () => {
    saveUserTheme(path.join(directory, 'themes'), 'tokyo-night', theme);
    fs.writeFileSync(path.join(directory, 'themes', 'broken.json'), '{ nope');
    fs.writeFileSync(path.join(directory, 'themes', 'notes.txt'), 'not a theme');

    expect(listUserThemes(path.join(directory, 'themes'))).toEqual([{ id: 'tokyo-night', file: theme }]);
  });

  it('lists nothing before the first theme is saved', () => {
    expect(listUserThemes(path.join(directory, 'missing'))).toEqual([]);
  });

  it('refuses ids that could leave the themes folder', () => {
    expect(() => saveUserTheme(directory, '../evil', theme)).toThrow(/theme id/);
    expect(() => saveUserTheme(directory, 'UPPER', theme)).toThrow(/theme id/);
    expect(() => deleteUserTheme(directory, '..')).toThrow(/theme id/);
    expect(() => saveUserTheme(directory, 'fine', ['not', 'an', 'object'])).toThrow(/JSON object/);
  });

  it('deletes a theme, and deleting it twice is harmless', () => {
    saveUserTheme(directory, 'tokyo-night', theme);
    deleteUserTheme(directory, 'tokyo-night');
    deleteUserTheme(directory, 'tokyo-night');
    expect(listUserThemes(directory)).toEqual([]);
  });

  it('reads colors.toml from an Omarchy theme folder', () => {
    const folder = path.join(directory, 'tokyo-night');
    fs.mkdirSync(folder);
    fs.writeFileSync(path.join(folder, 'colors.toml'), 'background = "#1a1b26"\n');

    expect(readOmarchyThemeFolder(folder)).toEqual({ folderName: 'tokyo-night', content: 'background = "#1a1b26"\n' });
    expect(() => readOmarchyThemeFolder(directory)).toThrow(/colors\.toml/);
  });
});
