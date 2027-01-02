const mockFile = { content: {} };
jest.mock('electron-store', () => {
  const { get, set } = require('lodash');
  return { default: jest.fn(() => ({
    get: (key, fallback) => get(mockFile.content, key, fallback),
    set: (key, value) => set(mockFile.content, key, value)
  })) };
});

const startApp = (content = mockFile.content) => {
  mockFile.content = JSON.parse(JSON.stringify(content));
  let store;
  jest.isolateModules(() => {
    store = require('../../src/store/preferences');
  });
  return store;
};
const isOn = ({ getPreferences }) => getPreferences().cache.file.enabled;

describe('file cache preference', () => {
  test('is on in a new install', () => {
    expect(isOn(startApp({}))).toBe(true);
  });

  test('is turned on for whoever has the earlier default saved', () => {
    const store = startApp({ preferences: { cache: { file: { enabled: false } }, request: { timeout: 5 } } });

    expect(isOn(store)).toBe(true);
    expect(store.getPreferences().request.timeout).toBe(5);
  });

  test.each([
    ['a new install', {}],
    ['an install with preferences', { preferences: { cache: { file: { enabled: false } } } }]
  ])('stays off once the user turns it off, in %s', async (_, content) => {
    const { getPreferences, savePreferences } = startApp(content);
    const preferences = getPreferences();
    await savePreferences({ ...preferences, cache: { ...preferences.cache, file: { enabled: false } } });

    expect(isOn(startApp())).toBe(false);
  });
});
