const { app, ipcMain } = require('electron');
const { default: Store } = require('electron-store');
const { preferencesUtil } = require('../store/preferences');
const { checkForUpdates, getReleaseSource } = require('../ipc/updates');
const { isPortable } = require('../utils/user-data-path');

/**
 * Automatic updates. Once a day at most, Routejay reads the list of its releases (one GET, nothing about the
 * user in it; docs/privacy/network-inventory.md). Strict network mode stops it.
 *
 * Two kinds of update:
 * - Mandatory: a release marked as a security fix, or one that sets a minimum version above the installed
 *   one. Always looked for, whatever the user chose; it cannot be postponed or skipped. Where the app can
 *   replace itself (Windows installer, AppImage) it is downloaded and installed when the app closes, never in
 *   the middle of work. Elsewhere (macOS while it is unsigned, .deb, portable copies) the user is told and
 *   downloads it.
 * - Optional: everything else. Acted on only when the user keeps "Install updates automatically" on (asked on
 *   first launch, on by default); it can be postponed or skipped from the notice or in Preferences › Updates.
 *
 * The release list decides what to install; electron-updater only downloads that exact release's files and
 * checks their hashes (latest.yml / latest-linux.yml published with the installers).
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const TICK_MS = 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 30 * 1000;
const POSTPONE_MS = 7 * DAY_MS;

/** Whether this copy of the app can download and install a new version of itself. */
const canInstallInPlace = ({ platform, env, portable }) => {
  if (portable) return false;
  if (platform === 'win32') return !env.PORTABLE_EXECUTABLE_DIR;
  if (platform === 'linux') return Boolean(env.APPIMAGE);
  return false;
};

/**
 * What to do with a check's result: null, or the version to offer and whether it is mandatory.
 * `settings` holds the user's choice (`automatic`) and what they postponed or skipped.
 */
const decideUpdate = (summary, settings, now) => {
  const latest = summary.releases[0];
  if (!latest) return null;
  const security = summary.releases.some((release) => release.security);
  if (summary.mustUpdate || security) {
    return { version: latest.version, name: latest.name, url: latest.url, mandatory: true, security };
  }
  if (!settings.automatic) return null;
  if (settings.skippedVersion === latest.version) return null;
  if (settings.postponedUntil && now < Date.parse(settings.postponedUntil)) return null;
  return { version: latest.version, name: latest.name, url: latest.url, mandatory: false, security: false };
};

/** Whether a daily check is due: a day has passed, or a mandatory update found earlier is still not installed. */
const isCheckDue = (state, now) => {
  if (state.pendingMandatoryVersion) return true;
  const last = Date.parse(state.lastCheckedAt || '');
  return Number.isNaN(last) || now - last >= DAY_MS;
};

const createUpdateState = () => new Store({ name: 'updates', clearInvalidConfig: true });

const createAutoUpdater = ({
  store,
  getSettings,
  isStrictNetworkEnabled,
  check,
  installer,
  inPlace,
  send,
  now = () => Date.now()
}) => {
  let status = { state: 'idle', update: null, inPlace, error: null };
  let running = null;

  const publish = (next) => {
    status = { ...status, ...next };
    send('main:update-status', status);
  };

  const settings = () => ({
    automatic: getSettings().automatic !== false,
    skippedVersion: store.get('skippedVersion', null),
    postponedUntil: store.get('postponedUntil', null)
  });

  const download = async (update) => {
    publish({ state: 'downloading', update, error: null });
    await installer.prepare(update.version);
    publish({ state: 'ready' });
  };

  const run = async ({ force = false } = {}) => {
    if (isStrictNetworkEnabled()) return status;
    if (!force && !isCheckDue({ lastCheckedAt: store.get('lastCheckedAt'), pendingMandatoryVersion: store.get('pendingMandatoryVersion') }, now())) {
      return status;
    }
    if (status.state === 'downloading' || status.state === 'ready') return status;

    let summary;
    try {
      summary = await check();
    } catch (error) {
      // Offline or GitHub unavailable: try again at the next tick, without telling anyone.
      return status;
    }
    store.set('lastCheckedAt', new Date(now()).toISOString());

    const update = decideUpdate(summary, settings(), now());
    if (!update) {
      store.delete('pendingMandatoryVersion');
      publish({ state: 'idle', update: null, error: null });
      return status;
    }
    if (update.mandatory) store.set('pendingMandatoryVersion', update.version);

    if (!inPlace) {
      publish({ state: 'available', update, error: null });
      return status;
    }
    try {
      await download(update);
    } catch (error) {
      publish({ state: 'available', update, error: 'DOWNLOAD_FAILED' });
    }
    return status;
  };

  const runOnce = (options) => {
    if (!running) {
      running = run(options).finally(() => {
        running = null;
      });
    }
    return running;
  };

  return {
    getStatus: () => status,
    run: runOnce,
    installNow: () => {
      if (status.state !== 'ready') return false;
      installer.installNow();
      return true;
    },
    postpone: () => {
      if (!status.update || status.update.mandatory) return status;
      store.set('postponedUntil', new Date(now() + POSTPONE_MS).toISOString());
      installer.cancelInstallOnQuit();
      publish({ state: 'idle', update: null });
      return status;
    },
    // A version the user chose in Preferences › Updates after checking by hand.
    downloadVersion: async (version) => {
      if (!inPlace || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(String(version))) return status;
      if (status.state === 'downloading' || status.state === 'ready') return status;
      try {
        await download({ version, mandatory: false, security: false });
      } catch (error) {
        publish({ state: 'idle', update: null, error: 'DOWNLOAD_FAILED' });
      }
      return status;
    },
    skip: () => {
      if (!status.update || status.update.mandatory) return status;
      store.set('skippedVersion', status.update.version);
      installer.cancelInstallOnQuit();
      publish({ state: 'idle', update: null });
      return status;
    }
  };
};

/** Downloads and installs one exact release with electron-updater, from that release's own files. */
const createElectronInstaller = () => {
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;
  autoUpdater.logger = null;

  return {
    prepare: async (version) => {
      autoUpdater.setFeedURL({ provider: 'generic', url: getReleaseSource().downloadUrl(version) });
      autoUpdater.autoInstallOnAppQuit = true;
      const result = await autoUpdater.checkForUpdates();
      if (!result || result.updateInfo.version !== version) throw new Error('UPDATE_MISMATCH');
      await autoUpdater.downloadUpdate();
    },
    installNow: () => autoUpdater.quitAndInstall(false, true),
    cancelInstallOnQuit: () => {
      autoUpdater.autoInstallOnAppQuit = false;
    }
  };
};

const registerAutoUpdate = (mainWindow) => {
  const send = (channel, payload) => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
  };
  const inPlace = canInstallInPlace({ platform: process.platform, env: process.env, portable: isPortable() });
  const store = createUpdateState();

  const updater = createAutoUpdater({
    store,
    getSettings: () => preferencesUtil.getUpdateSettings(),
    isStrictNetworkEnabled: () => preferencesUtil.isStrictNetworkEnabled(),
    check: () => checkForUpdates({ isStrictNetworkEnabled: () => preferencesUtil.isStrictNetworkEnabled(), currentVersion: app.getVersion() }),
    installer: inPlace ? createElectronInstaller() : null,
    inPlace,
    send
  });

  ipcMain.handle('renderer:updates:status', () => updater.getStatus());
  ipcMain.handle('renderer:updates:install-now', () => updater.installNow());
  ipcMain.handle('renderer:updates:postpone', () => updater.postpone());
  ipcMain.handle('renderer:updates:skip', () => updater.skip());
  ipcMain.handle('renderer:updates:download', (event, version) => updater.downloadVersion(version));

  // Only installed copies look for updates by themselves; development and e2e runs never do.
  if (!app.isPackaged) return updater;

  setTimeout(() => updater.run(), FIRST_CHECK_DELAY_MS);
  setInterval(() => updater.run(), TICK_MS);
  return updater;
};

module.exports = { registerAutoUpdate, createAutoUpdater, decideUpdate, isCheckDue, canInstallInPlace, DAY_MS, POSTPONE_MS };
