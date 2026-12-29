const { app, ipcMain } = require('electron');
const { REPOSITORY_URL } = require('../branding');
const { preferencesUtil } = require('../store/preferences');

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
const TIMEOUT_MS = 15000;
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const MAX_NOTES_LENGTH = 20000;

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
const SECURITY_MARK = /<!--\s*routejay:security\s*-->/i;
const MINIMUM_VERSION_MARK = /<!--\s*routejay:minimum-version\s+(v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\s*-->/i;
const MARKS = /<!--\s*routejay:[^>]*-->\s*/gi;

const parseVersion = (text) => {
  const match = VERSION.exec(String(text || '').trim());
  if (!match) return null;
  return { numbers: match.slice(1, 4).map(Number), prerelease: match[4] || null, text: `${match[1]}.${match[2]}.${match[3]}${match[4] ? `-${match[4]}` : ''}` };
};

// Semantic version order: numbers first, then a version without a prerelease tag above one with it.
const compareVersions = (a, b) => {
  for (let i = 0; i < 3; i++) {
    if (a.numbers[i] !== b.numbers[i]) return a.numbers[i] - b.numbers[i];
  }
  if (a.prerelease === b.prerelease) return 0;
  if (!a.prerelease) return 1;
  if (!b.prerelease) return -1;
  return a.prerelease.localeCompare(b.prerelease, 'en', { numeric: true });
};

const readCappedJson = async (response) => {
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) throw new Error('UPDATES_UNREADABLE');
    chunks.push(Buffer.from(chunk));
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('UPDATES_UNREADABLE');
  }
};

/**
 * The releases newer than `currentVersion`, newest first. Prereleases count only for someone already on one.
 * `mustUpdate` holds when one of them sets a minimum version above the installed one.
 */
const summarizeReleases = (entries, currentVersion) => {
  const current = parseVersion(currentVersion);
  if (!current || !Array.isArray(entries)) throw new Error('UPDATES_UNREADABLE');

  const releases = entries
    .filter((entry) => entry && !entry.draft && (!entry.prerelease || current.prerelease))
    .map((entry) => {
      const version = parseVersion(entry.tag_name);
      if (!version || compareVersions(version, current) <= 0) return null;
      const body = typeof entry.body === 'string' ? entry.body : '';
      const minimum = parseVersion(MINIMUM_VERSION_MARK.exec(body)?.[1]);
      const url = typeof entry.html_url === 'string' && entry.html_url.startsWith(`${REPOSITORY_URL}/releases/`) ? entry.html_url : `${REPOSITORY_URL}/releases`;
      return {
        version,
        name: typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : version.text,
        publishedAt: typeof entry.published_at === 'string' ? entry.published_at : null,
        notes: body.replace(MARKS, '').trim().slice(0, MAX_NOTES_LENGTH),
        url,
        security: SECURITY_MARK.test(body),
        minimum
      };
    })
    .filter(Boolean)
    .sort((a, b) => compareVersions(b.version, a.version));

  const mustUpdate = releases.some(({ minimum }) => minimum && compareVersions(current, minimum) < 0);
  return {
    currentVersion: current.text,
    mustUpdate,
    releases: releases.map(({ version, minimum, ...release }) => ({ ...release, version: version.text }))
  };
};

const checkForUpdates = async ({ fetchImpl = fetch, isStrictNetworkEnabled, currentVersion, releasesUrl = getReleaseSource().releasesUrl }) => {
  if (isStrictNetworkEnabled()) throw new Error('STRICT_NETWORK');
  let response;
  try {
    response = await fetchImpl(releasesUrl, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'error'
    });
  } catch {
    throw new Error('UPDATES_UNREACHABLE');
  }
  if (!response.ok) throw new Error(`UPDATES_UNAVAILABLE (${response.status})`);
  return { ...summarizeReleases(await readCappedJson(response), currentVersion), checkedAt: new Date().toISOString() };
};

const registerUpdatesIpc = () => {
  ipcMain.handle('renderer:updates:check', () => checkForUpdates({
    isStrictNetworkEnabled: () => preferencesUtil.isStrictNetworkEnabled(),
    currentVersion: app.getVersion()
  }));
};

module.exports = registerUpdatesIpc;
module.exports.checkForUpdates = checkForUpdates;
module.exports.summarizeReleases = summarizeReleases;
module.exports.RELEASES_URL = RELEASES_URL;
module.exports.getReleaseSource = getReleaseSource;
