const fs = require('fs');
const path = require('path');

/**
 * Where each collection's server writes its logs. Kept in the app data folder and not in the collection,
 * because a container name or a log file path only makes sense on this machine.
 */

const FILE_NAME = 'server-log-sources.json';

// Docker's own rule for container names, which also keeps a value starting with "-" from reading as a flag.
const CONTAINER_NAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,254}$/;

// `requestIdHeader`: each request also carries an X-Request-Id, so the lines that mention it can be told apart.
const normalizeSource = (source) => {
  if (!source || typeof source !== 'object') return null;
  const requestIdHeader = source.requestIdHeader === true;
  if (source.type === 'docker' && typeof source.container === 'string' && CONTAINER_NAME.test(source.container)) {
    return { type: 'docker', container: source.container, requestIdHeader };
  }
  if (source.type === 'file' && typeof source.path === 'string' && path.isAbsolute(source.path)) {
    return { type: 'file', path: source.path, requestIdHeader };
  }
  return null;
};

// Windows refuses to replace a file that an indexer or antivirus holds open for a moment.
const RENAME_RETRIES = 5;
const replaceFile = (from, to) => {
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (error) {
      if (attempt >= RENAME_RETRIES || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
    }
  }
};

const createServerLogSourcesStore = (directory) => {
  const filePath = path.join(directory, FILE_NAME);

  const readAll = () => {
    try {
      const { sources } = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return sources && typeof sources === 'object' && !Array.isArray(sources) ? sources : {};
    } catch (error) {
      return {};
    }
  };

  const get = (collectionPath) => normalizeSource(readAll()[collectionPath]);

  const set = (collectionPath, source) => {
    const normalized = source ? normalizeSource(source) : null;
    if (source && !normalized) {
      throw new Error('invalid-source');
    }
    const sources = readAll();
    if (normalized) sources[collectionPath] = normalized;
    else delete sources[collectionPath];

    const temporaryPath = `${filePath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify({ sources }, null, 2));
    replaceFile(temporaryPath, filePath);
    return normalized;
  };

  return { get, set };
};

module.exports = { createServerLogSourcesStore, CONTAINER_NAME };
