const { app, ipcMain } = require('electron');
const { REPOSITORY_URL } = require('../branding');
const { preferencesUtil } = require('../store/preferences');
const { readReleases, summarizeReleases } = require('../utils/releases');

/**
 * Preferences › Updates: lists the Routejay releases newer than the installed one, with their notes.
 * It reads the public releases of Routejay's repository only when the user presses "Check for updates":
 * one GET with nothing about the user in it. It is listed in docs/privacy/network-inventory.md, and
 * strict network mode refuses it. Installing stays a download the user starts.
 *
 * A release marks itself in its notes with HTML comments, which GitHub does not show:
 *   <!-- routejay:security -->              the release fixes a security problem
 *   <!-- routejay:minimum-version 1.0.3 --> versions below 1.0.3 must update (a fix too important to skip)
 */

const RELEASES_URL = `${REPOSITORY_URL.replace('https://github.com/', 'https://api.github.com/repos/')}/releases?per_page=30`;

/**
 * Where releases are read and downloaded from. ROUTEJAY_UPDATE_SERVER points both at a test server
 * (`<server>/releases`, `<server>/download/v<version>/`) to rehearse an update before publishing it
 * (publishing.md); without it, Routejay's GitHub releases.
 */
const getReleaseSource = (env = process.env) => {
  const server = env.ROUTEJAY_UPDATE_SERVER ? env.ROUTEJAY_UPDATE_SERVER.replace(/\/+$/, '') : null;
  return {
    releasesUrl: server ? `${server}/releases` : RELEASES_URL,
    downloadUrl: (version) => (server ? `${server}/download/v${version}` : `${REPOSITORY_URL}/releases/download/v${version}`)
  };
};

// Only a page of the repository's own releases, whatever the answer says.
const releasePage = ({ html_url: url }) => (typeof url === 'string' && url.startsWith(`${REPOSITORY_URL}/releases/`) ? url : `${REPOSITORY_URL}/releases`);

const checkForUpdates = async ({ fetchImpl, isStrictNetworkEnabled, currentVersion, releasesUrl = getReleaseSource().releasesUrl }) => {
  if (isStrictNetworkEnabled()) throw new Error('STRICT_NETWORK');
  const entries = await readReleases(releasesUrl, { fetchImpl, accept: 'application/vnd.github+json' });
  return { ...summarizeReleases(entries, currentVersion, releasePage), checkedAt: new Date().toISOString() };
};

const registerUpdatesIpc = () => {
  ipcMain.handle('renderer:updates:check', () => checkForUpdates({
    isStrictNetworkEnabled: () => preferencesUtil.isStrictNetworkEnabled(),
    currentVersion: app.getVersion()
  }));
};

module.exports = registerUpdatesIpc;
module.exports.checkForUpdates = checkForUpdates;
module.exports.summarizeReleases = (entries, currentVersion) => summarizeReleases(entries, currentVersion, releasePage);
module.exports.RELEASES_URL = RELEASES_URL;
module.exports.getReleaseSource = getReleaseSource;
