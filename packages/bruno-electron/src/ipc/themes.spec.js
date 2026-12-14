const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

jest.mock('../store/preferences', () => ({ preferencesUtil: { isStrictNetworkEnabled: () => false } }));
jest.mock('electron', () => ({
  app: { getPath: jest.fn() },
  dialog: { showOpenDialog: jest.fn() },
  ipcMain: { handle: jest.fn() }
}));

const {
  listUserThemes,
  saveUserTheme,
  deleteUserTheme,
  readOmarchyThemeFolder,
  fetchCatalogIndex,
  fetchCatalogJson,
  CATALOG_URL
} = require('./themes');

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

describe('the theme catalog', () => {
  const answer = (body, status = 200) => jest.fn(async () => ({ ok: status === 200, status, text: async () => JSON.stringify(body) }));
  const allowed = { isStrictNetworkEnabled: () => false };

  it('is read from the catalog folder of RestLab\'s repository', async () => {
    const fetchImpl = answer({ version: 1, themes: [] });
    await fetchCatalogIndex({ ...allowed, fetchImpl });
    expect(CATALOG_URL).toBe('https://raw.githubusercontent.com/diegobarreramilla/restlab/main/themes-catalog/');
    expect(fetchImpl).toHaveBeenCalledWith(`${CATALOG_URL}index.json`, expect.any(Object));
  });

  it('keeps the entries it can serve and drops the rest', async () => {
    const good = { id: 'nord-ish', name: 'Nord-ish', mode: 'dark', file: 'nord-ish.json' };
    const fetchImpl = answer({ version: 1, themes: [good, { ...good, file: '../escape.json' }, { ...good, mode: 'sepia' }, null] });
    expect(await fetchCatalogIndex({ ...allowed, fetchImpl })).toEqual([good]);
  });

  it('refuses an index of another version and a failed answer', async () => {
    await expect(fetchCatalogIndex({ ...allowed, fetchImpl: answer({ version: 2, themes: [] }) })).rejects.toThrow(/format/);
    await expect(fetchCatalogIndex({ ...allowed, fetchImpl: answer({}, 404) })).rejects.toThrow(/404/);
  });

  it('fetches only catalog file names', async () => {
    const fetchImpl = answer({});
    await expect(fetchCatalogJson('../../secrets.json', { ...allowed, fetchImpl })).rejects.toThrow(/catalog/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('makes no request in strict network mode', async () => {
    const fetchImpl = answer({ version: 1, themes: [] });
    await expect(fetchCatalogIndex({ isStrictNetworkEnabled: () => true, fetchImpl })).rejects.toThrow('STRICT_NETWORK');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
