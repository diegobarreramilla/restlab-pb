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
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-themes-'));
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
    expect(() => readOmarchyThemeFolder(directory)).toThrow('NOT_AN_OMARCHY_THEME');
  });
});

describe('the theme catalog', () => {
  const answer = (body, status = 200) => jest.fn(async () => new Response(JSON.stringify(body), { status }));
  const allowed = { isStrictNetworkEnabled: () => false };

  it('is read from the catalog folder of Routejay\'s repository', async () => {
    const fetchImpl = answer({ version: 1, themes: [] });
    await fetchCatalogIndex({ ...allowed, fetchImpl });
    expect(CATALOG_URL).toBe('https://raw.githubusercontent.com/diegobarreramilla/routejay-pb/main/themes-catalog/');
    expect(fetchImpl).toHaveBeenCalledWith(`${CATALOG_URL}index.json`, expect.objectContaining({ redirect: 'error' }));
  });

  it('keeps the entries it can serve and drops the rest', async () => {
    const good = { id: 'nord-ish', name: 'Nord-ish', mode: 'dark', file: 'nord-ish.json', author: 'Someone', license: 'MIT', colors: { bg: '#2e3440', fg: '#eceff4', accent: '#88c0d0' } };
    const fetchImpl = answer({ version: 1, themes: [good, { ...good, file: '../escape.json' }, { ...good, mode: 'sepia' }, { ...good, id: '../x' }, null] });
    expect(await fetchCatalogIndex({ ...allowed, fetchImpl })).toEqual([good]);
  });

  it('passes on only hex preview colours, which go into inline styles', async () => {
    const entry = { id: 'odd', name: 'Odd', mode: 'dark', file: 'odd.json', colors: { bg: 'url(https://tracker.example/x)', fg: '#fff', accent: 'red' } };
    const [shown] = await fetchCatalogIndex({ ...allowed, fetchImpl: answer({ version: 1, themes: [entry] }) });
    expect(shown.colors).toEqual({ fg: '#fff' });
  });

  it('stops reading an answer larger than 1 MB', async () => {
    const huge = jest.fn(async () => new Response(`"${'x'.repeat(1024 * 1024 + 1)}"`));
    await expect(fetchCatalogJson('index.json', { ...allowed, fetchImpl: huge })).rejects.toThrow('CATALOG_TOO_LARGE');
  });

  it('refuses an index of another version and a failed answer', async () => {
    await expect(fetchCatalogIndex({ ...allowed, fetchImpl: answer({ version: 2, themes: [] }) })).rejects.toThrow('CATALOG_UNSUPPORTED');
    await expect(fetchCatalogIndex({ ...allowed, fetchImpl: answer({}, 404) })).rejects.toThrow('CATALOG_UNAVAILABLE (404)');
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
