const path = require('path');
const { default: Store } = require('electron-store');

// Repositories whose own configuration the user agreed to run. Kept by folder, on this machine only.
let store = null;
const getStore = () => {
  if (!store) {
    store = new Store({ name: 'git-trust', clearInvalidConfig: true });
  }
  return store;
};

// Windows paths are case-insensitive, so the same repository must not need trusting twice.
const keyOf = (gitRootPath) => {
  const resolved = path.resolve(gitRootPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
};

const isRepositoryTrusted = (gitRootPath) => (getStore().get('repositories') || []).includes(keyOf(gitRootPath));

const trustRepository = (gitRootPath) => {
  const repositories = getStore().get('repositories') || [];
  const key = keyOf(gitRootPath);
  if (!repositories.includes(key)) {
    getStore().set('repositories', [...repositories, key]);
  }
};

module.exports = { isRepositoryTrusted, trustRepository };
