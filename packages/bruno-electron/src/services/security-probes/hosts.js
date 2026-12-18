const fs = require('fs');
const path = require('path');

/**
 * The hosts outside this machine that the user declared their own, per collection, so security probes may
 * send to them. Kept in the app data folder, not in the collection: a teammate who opens the collection has
 * not declared anything.
 */

const FILE_NAME = 'security-probe-hosts.json';
const HOST = /^[a-z0-9.-]{1,253}(?::\d{1,5})?$|^\[[0-9a-f:.]{2,45}\](?::\d{1,5})?$/;

const normalizeHost = (host) => (typeof host === 'string' && HOST.test(host.trim().toLowerCase()) ? host.trim().toLowerCase() : null);

const createSecurityProbeHostsStore = (directory) => {
  const filePath = path.join(directory, FILE_NAME);

  const readAll = () => {
    try {
      const { hosts } = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return hosts && typeof hosts === 'object' && !Array.isArray(hosts) ? hosts : {};
    } catch (error) {
      return {};
    }
  };

  const list = (collectionPath) => {
    const hosts = readAll()[collectionPath];
    return Array.isArray(hosts) ? hosts.map(normalizeHost).filter(Boolean) : [];
  };

  const add = (collectionPath, host) => {
    const normalized = normalizeHost(host);
    if (!normalized) throw new Error('invalid-host');
    const all = readAll();
    all[collectionPath] = [...new Set([...list(collectionPath), normalized])];
    const temporaryPath = `${filePath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify({ hosts: all }, null, 2));
    fs.renameSync(temporaryPath, filePath);
    return all[collectionPath];
  };

  return { list, add };
};

module.exports = { createSecurityProbeHostsStore, normalizeHost };
