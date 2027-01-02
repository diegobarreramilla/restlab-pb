jest.mock('electron', () => ({ app: {}, ipcMain: { handle: jest.fn() } }));
jest.mock('electron-store', () => ({ default: jest.fn() }));
jest.mock('../store/preferences', () => ({ preferencesUtil: {} }));

const { createAutoUpdater, decideUpdate, isCheckDue, canInstallInPlace, DAY_MS, POSTPONE_MS } = require('./auto-update');

const release = (version, extra = {}) => ({ version, name: `Routejay ${version}`, url: `https://example.test/${version}`, security: false, ...extra });
const summary = (releases, mustUpdate = false) => ({ currentVersion: '1.0.0', mustUpdate, releases });
const NOW = Date.parse('2027-01-10T12:00:00Z');

const memoryStore = (initial = {}) => {
  const data = { ...initial };
  return {
    data,
    get: (key, fallback) => (key in data ? data[key] : fallback),
    set: (key, value) => {
      data[key] = value;
    },
    delete: (key) => {
      delete data[key];
    }
  };
};

const makeUpdater = ({ store = memoryStore(), automatic = true, strict = false, result, inPlace = true, now = NOW } = {}) => {
  const installer = { prepare: jest.fn().mockResolvedValue(), installNow: jest.fn(), cancelInstallOnQuit: jest.fn() };
  const send = jest.fn();
  const check = jest.fn().mockResolvedValue(result);
  const updater = createAutoUpdater({
    store,
    getSettings: () => ({ automatic }),
    isStrictNetworkEnabled: () => strict,
    check,
    installer,
    inPlace,
    send,
    now: () => now
  });
  return { updater, installer, send, check, store };
};

describe('decideUpdate', () => {
  const settings = { automatic: true, skippedVersion: null, postponedUntil: null };

  it('offers nothing when there is no newer release', () => {
    expect(decideUpdate(summary([]), settings, NOW)).toBeNull();
  });

  it('marks a security release as mandatory even with automatic updates off', () => {
    const decision = decideUpdate(summary([release('1.0.2'), release('1.0.1', { security: true })]), { ...settings, automatic: false }, NOW);
    expect(decision).toMatchObject({ version: '1.0.2', mandatory: true, security: true });
  });

  it('marks a minimum version above the installed one as mandatory', () => {
    expect(decideUpdate(summary([release('1.1.0')], true), { ...settings, automatic: false }, NOW)).toMatchObject({ mandatory: true });
  });

  it('ignores a skipped or postponed mandatory choice', () => {
    const decision = decideUpdate(summary([release('1.0.1', { security: true })]), { automatic: false, skippedVersion: '1.0.1', postponedUntil: new Date(NOW + DAY_MS).toISOString() }, NOW);
    expect(decision).toMatchObject({ mandatory: true });
  });

  it('offers an optional update only with automatic updates on', () => {
    expect(decideUpdate(summary([release('1.1.0')]), settings, NOW)).toMatchObject({ version: '1.1.0', mandatory: false });
    expect(decideUpdate(summary([release('1.1.0')]), { ...settings, automatic: false }, NOW)).toBeNull();
  });

  it('respects a skipped version and a postponement until it ends', () => {
    expect(decideUpdate(summary([release('1.1.0')]), { ...settings, skippedVersion: '1.1.0' }, NOW)).toBeNull();
    expect(decideUpdate(summary([release('1.1.1')]), { ...settings, skippedVersion: '1.1.0' }, NOW)).toMatchObject({ version: '1.1.1' });
    const postponedUntil = new Date(NOW + DAY_MS).toISOString();
    expect(decideUpdate(summary([release('1.1.0')]), { ...settings, postponedUntil }, NOW)).toBeNull();
    expect(decideUpdate(summary([release('1.1.0')]), { ...settings, postponedUntil }, NOW + 2 * DAY_MS)).toMatchObject({ version: '1.1.0' });
  });
});

describe('isCheckDue', () => {
  it('checks once a day, at once the first time, and at every start while a mandatory update is pending', () => {
    expect(isCheckDue({}, NOW)).toBe(true);
    expect(isCheckDue({ lastCheckedAt: new Date(NOW - DAY_MS / 2).toISOString() }, NOW)).toBe(false);
    expect(isCheckDue({ lastCheckedAt: new Date(NOW - DAY_MS).toISOString() }, NOW)).toBe(true);
    expect(isCheckDue({ lastCheckedAt: new Date(NOW - 60000).toISOString(), pendingMandatoryVersion: '1.0.1' }, NOW)).toBe(true);
  });
});

describe('canInstallInPlace', () => {
  it('installs by itself only from the Windows installer and the AppImage', () => {
    expect(canInstallInPlace({ platform: 'win32', env: {}, portable: false })).toBe(true);
    expect(canInstallInPlace({ platform: 'win32', env: { PORTABLE_EXECUTABLE_DIR: 'D:\\' }, portable: false })).toBe(false);
    expect(canInstallInPlace({ platform: 'linux', env: { APPIMAGE: '/opt/routejay.AppImage' }, portable: false })).toBe(true);
    expect(canInstallInPlace({ platform: 'linux', env: {}, portable: false })).toBe(false);
    expect(canInstallInPlace({ platform: 'darwin', env: {}, portable: false })).toBe(false);
    expect(canInstallInPlace({ platform: 'linux', env: { APPIMAGE: '/usb/routejay.AppImage' }, portable: true })).toBe(false);
  });
});

describe('createAutoUpdater', () => {
  it('does not connect in strict network mode', async () => {
    const { updater, check } = makeUpdater({ strict: true, result: summary([release('1.0.1', { security: true })]) });
    await updater.run();
    expect(check).not.toHaveBeenCalled();
  });

  it('does not check again within a day', async () => {
    const { updater, check } = makeUpdater({ store: memoryStore({ lastCheckedAt: new Date(NOW - 1000).toISOString() }), result: summary([]) });
    await updater.run();
    expect(check).not.toHaveBeenCalled();
  });

  it('downloads a mandatory update to install on quit, and remembers it until it is gone', async () => {
    const { updater, installer, send, store } = makeUpdater({ automatic: false, result: summary([release('1.0.1', { security: true })]) });
    await updater.run();
    expect(installer.prepare).toHaveBeenCalledWith('1.0.1');
    expect(updater.getStatus()).toMatchObject({ state: 'ready', update: { version: '1.0.1', mandatory: true } });
    expect(send).toHaveBeenLastCalledWith('main:update-status', expect.objectContaining({ state: 'ready' }));
    expect(store.data.pendingMandatoryVersion).toBe('1.0.1');
    expect(store.data.lastCheckedAt).toBe(new Date(NOW).toISOString());
  });

  it('refuses to postpone or skip a mandatory update', async () => {
    const { updater, installer, store } = makeUpdater({ result: summary([release('1.0.1', { security: true })]) });
    await updater.run();
    updater.postpone();
    updater.skip();
    expect(installer.cancelInstallOnQuit).not.toHaveBeenCalled();
    expect(store.data.skippedVersion).toBeUndefined();
    expect(updater.getStatus().state).toBe('ready');
  });

  it('postpones an optional update for a week and cancels its install on quit', async () => {
    const { updater, installer, store } = makeUpdater({ result: summary([release('1.1.0')]) });
    await updater.run();
    updater.postpone();
    expect(installer.cancelInstallOnQuit).toHaveBeenCalled();
    expect(store.data.postponedUntil).toBe(new Date(NOW + POSTPONE_MS).toISOString());
    expect(updater.getStatus()).toMatchObject({ state: 'idle', update: null });
  });

  it('skips an optional version', async () => {
    const { updater, store } = makeUpdater({ result: summary([release('1.1.0')]) });
    await updater.run();
    updater.skip();
    expect(store.data.skippedVersion).toBe('1.1.0');
  });

  it('only tells the user where the app cannot replace itself', async () => {
    const { updater, installer } = makeUpdater({ inPlace: false, result: summary([release('1.0.1', { security: true })]) });
    await updater.run();
    expect(installer.prepare).not.toHaveBeenCalled();
    expect(updater.getStatus()).toMatchObject({ state: 'available', update: { mandatory: true } });
  });

  it('stays quiet when offline and tries again later', async () => {
    const { updater, check, store, send } = makeUpdater({});
    check.mockRejectedValue(new Error('UPDATES_UNREACHABLE'));
    await updater.run();
    expect(store.data.lastCheckedAt).toBeUndefined();
    expect(send).not.toHaveBeenCalled();
  });

  it('reports a failed download and keeps offering the update', async () => {
    const { updater, installer } = makeUpdater({ result: summary([release('1.1.0')]) });
    installer.prepare.mockRejectedValue(new Error('network'));
    await updater.run();
    expect(updater.getStatus()).toMatchObject({ state: 'available', error: 'DOWNLOAD_FAILED' });
  });

  it('installs now only once the download is ready', async () => {
    const { updater, installer } = makeUpdater({ result: summary([release('1.1.0')]) });
    expect(updater.installNow()).toBe(false);
    await updater.run();
    expect(updater.installNow()).toBe(true);
    expect(installer.installNow).toHaveBeenCalled();
  });

  it('downloads a version chosen by hand and rejects anything that is not a version', async () => {
    const { updater, installer } = makeUpdater({ automatic: false });
    await updater.downloadVersion('../../evil');
    expect(installer.prepare).not.toHaveBeenCalled();
    await updater.downloadVersion('1.2.0');
    expect(installer.prepare).toHaveBeenCalledWith('1.2.0');
    expect(updater.getStatus().state).toBe('ready');
  });
});
