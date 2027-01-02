const path = require('path');
const { default: Store } = require('electron-store');

/**
 * The hosts outside this machine that the user declared their own, per collection, so security probes may
 * send to them. Kept in the app data folder, not in the collection: a teammate who opens the collection has
 * not declared anything.
 */

const HOST = /^[a-z0-9.-]{1,253}(?::\d{1,5})?$|^\[[0-9a-f:.]{2,45}\](?::\d{1,5})?$/;

const normalizeHost = (host) => (typeof host === 'string' && HOST.test(host.trim().toLowerCase()) ? host.trim().toLowerCase() : null);

// Windows and macOS file systems ignore case, so `C:\Api` and `c:\api` are one collection.
const collectionKey = (collectionPath, platform) => {
  const resolved = (platform === 'win32' ? path.win32 : path.posix).resolve(collectionPath).replace(/[\\/]+$/, '');
  return platform === 'win32' || platform === 'darwin' ? resolved.toLowerCase() : resolved;
};

const createSecurityProbeHostsStore = ({ store = new Store({ name: 'security-probe-hosts', clearInvalidConfig: true }), platform = process.platform } = {}) => {
  const readAll = () => {
    const hosts = store.get('hosts');
    return hosts && typeof hosts === 'object' && !Array.isArray(hosts) ? hosts : {};
  };

  const list = (collectionPath) => {
    const hosts = readAll()[collectionKey(collectionPath, platform)];
    return Array.isArray(hosts) ? hosts.map(normalizeHost).filter(Boolean) : [];
  };

  const add = (collectionPath, host) => {
    const normalized = normalizeHost(host);
    if (!normalized) throw new Error('invalid-host');
    const all = readAll();
    const key = collectionKey(collectionPath, platform);
    all[key] = [...new Set([...list(collectionPath), normalized])];
    store.set('hosts', all);
    return all[key];
  };

  return { list, add };
};

module.exports = { createSecurityProbeHostsStore };
