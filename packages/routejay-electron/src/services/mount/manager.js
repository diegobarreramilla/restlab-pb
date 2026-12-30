const fs = require('node:fs');
const path = require('node:path');
const { setImmediate } = require('node:timers/promises');
const { parseValueByDataType } = require('@routejay/common/utils');
const { JobType, getPool, destroyPool } = require('../pool');
const parseFile = require('../pool/jobs/parse-file');
const { FileIndex, statFiles } = require('./file-index');
const { buildTree } = require('./tree-builder');
const { defaultClassify, resolveDenylist, sha256, uidForSeed, walk } = require('../../utils/mount');
const { getCollectionFormat, hasRequestExtension } = require('../../utils/filesystem');
const { getWsClient } = require('../../ipc/network/ws-event-handlers');
const { transientManager } = require('../transient');

// cold start only — collection-watcher handles live changes and writes through to the cache

let _envSecretsStore = null;
const getEnvSecretsStore = () => {
  if (!_envSecretsStore) {
    const EnvironmentSecretsStore = require('../../store/env-secrets');
    _envSecretsStore = new EnvironmentSecretsStore();
  }
  return _envSecretsStore;
};

const envHasSecrets = (env) => Array.isArray(env?.variables) && env.variables.some((v) => v.secret);

const hydrateEnvironments = (collectionPath, environments) => {
  if (!Array.isArray(environments)) return;
  const { decryptStringSafe } = require('../../utils/encryption');
  for (const env of environments) {
    if (!Array.isArray(env.variables)) continue;
    env.variables.forEach((variable, i) => {
      variable.uid = uidForSeed(`${env.uid}#var#${i}#${variable.name || ''}`);
    });
    if (!envHasSecrets(env)) continue;
    try {
      const envSecrets = getEnvSecretsStore().getEnvSecrets(collectionPath, env);
      for (const secret of envSecrets || []) {
        const variable = env.variables.find((v) => v.name === secret.name && v.secret);
        if (variable && secret.value) {
          const decrypted = decryptStringSafe(secret.value);
          variable.value = parseValueByDataType(decrypted.value, variable.dataType);
        }
      }
    } catch (err) {
      console.error('[mount] env secret hydration failed', err);
    }
  }
};

const sendTree = async (collectionUid, collectionPath, tree, emit) => {
  if (tree.routejayConfig) {
    try {
      const { transformRoutejayConfigAfterRead } = require('../../utils/transformRoutejayConfig');
      const { setRoutejayConfig } = require('../../store/routejay-config');
      const transformed = await transformRoutejayConfigAfterRead(tree.routejayConfig, collectionPath);
      tree.routejayConfig = transformed;
      setRoutejayConfig(collectionUid, transformed);
      emit.config(transformed);
    } catch (err) {
      console.error(`[mount:${collectionUid}] routejayConfig transform failed:`, err);
    }
  }
  hydrateEnvironments(collectionPath, tree.environments);
  emit.tree(tree);
};

const ensureTransientDirectory = () => {
  const base = transientManager.getDirectoryBase();
  if (!fs.existsSync(base)) fs.mkdirSync(base, { recursive: true });
  return fs.mkdtempSync(path.join(base, 'routejay-'));
};

// Below this, parsing here is quicker than starting the workers.
const MAX_FILES_WITHOUT_POOL = 200;
const MAX_BYTES_WITHOUT_POOL = 512n * 1024n;

const isWorthThePool = (files) =>
  files.length > MAX_FILES_WITHOUT_POOL || files.reduce((bytes, { size }) => bytes + size, 0n) > MAX_BYTES_WITHOUT_POOL;

const parseFiles = async (collectionPath, files) => {
  const parseSafely = async (file, parse) => {
    const { relativePath, format, type } = file;
    try {
      return await parse({ collectionPath, relativePath, format, type });
    } catch (err) {
      return { relativePath, error: { message: err.message, stack: err.stack } };
    }
  };

  if (isWorthThePool(files)) {
    const pool = getPool();
    return Promise.all(files.map((file) => parseSafely(file, (args) => pool.run(JobType.ParseFile, args))));
  }

  const results = [];
  for (const file of files) {
    results.push(await parseSafely(file, parseFile));
    await setImmediate();
  }
  return results;
};

// The files the watcher would load: those in the collection's own format, plus bruno.json.
const listCollection = async (collectionPath, routejayConfig) => {
  const collectionFormat = getCollectionFormat(collectionPath);
  const { files, directories } = walk(collectionPath, resolveDenylist(routejayConfig?.ignore), { skipUnreadable: true });

  const collectionFiles = files.flatMap((file) => {
    const classification = defaultClassify(file.relativePath);
    if (!classification) return [];
    const belongs = classification.type === 'config'
      ? collectionFormat === 'bru'
      : hasRequestExtension(file.relativePath, collectionFormat);
    return belongs ? [{ ...file, ...classification }] : [];
  });

  return { files: await statFiles(collectionFiles), directories };
};

const fingerprintOf = ({ files, directories }) => sha256([
  ...directories,
  ...files.map(({ relativePath, mtime, ctime, size }) => `${relativePath}:${mtime}:${ctime}:${size}`)
].join('\n'));

class MountManager {
  #index = null;
  #mounts = new Map();

  async mount({ win, collectionPath, collectionUid, routejayConfig, workspacePathname, emit }) {
    collectionPath = path.resolve(collectionPath);

    const existing = this.#mounts.get(collectionUid);
    if (existing) {
      // renderer reload: the watcher is still running, only the tree has to be sent again
      existing.win = win;
      existing.emit = emit;
      existing.routejayConfig = routejayConfig || existing.routejayConfig;
      await this.#loadTree(collectionUid, existing);
      return existing.tempDirectoryPath;
    }

    const tempDirectoryPath = ensureTransientDirectory();
    fs.writeFileSync(path.join(tempDirectoryPath, 'metadata.json'), JSON.stringify({ collectionPath }));

    const entry = {
      collectionPath,
      tempDirectoryPath,
      routejayConfig,
      win,
      emit
    };
    this.#mounts.set(collectionUid, entry);

    entry.emit.loading(true);
    try {
      await this.#loadTree(collectionUid, entry);

      // skip the startup walk (already done) and stage live edits into the cache
      const collectionWatcher = require('../../app/collection-watcher');
      collectionWatcher.addWatcher(entry.win, collectionPath, collectionUid, routejayConfig, false, false, {
        ignoreInitial: true,
        fileIndex: this.#getIndex(),
        workspacePathname: workspacePathname || null,
        onReady: () => this.#reloadIfChanged(collectionUid, entry)
      });
      collectionWatcher.addTempDirectoryWatcher(entry.win, tempDirectoryPath, collectionUid, collectionPath);
    } catch (err) {
      this.#mounts.delete(collectionUid);
      throw err;
    } finally {
      entry.emit.loading(false);
    }
    return tempDirectoryPath;
  }

  async unmount(collectionUid) {
    try {
      getWsClient()?.closeForCollection(collectionUid);
    } catch (_) {}

    const entry = this.#mounts.get(collectionUid);
    if (!entry) return;
    this.#mounts.delete(collectionUid);
    const collectionWatcher = require('../../app/collection-watcher');
    try {
      collectionWatcher.removeWatcher(entry.collectionPath, entry.win, collectionUid);
    } catch (_) {}
  }

  async shutdown({ force = false } = {}) {
    await Promise.all(
      Array.from(this.#mounts.keys()).map((uid) => this.unmount(uid).catch(() => {}))
    );
    await destroyPool({ force }).catch(() => {});
    this.#index = null;
  }

  clearCollectionIndex(collectionPath) {
    this.#getIndex().clearCollection(path.resolve(collectionPath));
  }

  async #loadTree(collectionUid, entry) {
    const { collectionPath } = entry;
    const listing = await listCollection(collectionPath, entry.routejayConfig);
    entry.fingerprint = fingerprintOf(listing);

    const { state, changed, removed } = await this.#readCache(collectionPath, listing.files);
    const parsed = await parseFiles(collectionPath, changed);
    for (const { relativePath, data, raw, error } of parsed) state.set(relativePath, { data, raw, error });
    this.#writeCache(collectionPath, parsed, removed);

    const { getRequestUid } = require('../../cache/requestUids');
    const tree = buildTree(collectionPath, state, { uidFor: getRequestUid, directories: listing.directories });
    await sendTree(collectionUid, collectionPath, tree, entry.emit);
  }

  // The watcher does not report what changed between reading the collection and being ready.
  async #reloadIfChanged(collectionUid, entry) {
    try {
      const listing = await listCollection(entry.collectionPath, entry.routejayConfig);
      if (this.#mounts.get(collectionUid) !== entry || fingerprintOf(listing) === entry.fingerprint) return;
      await this.#loadTree(collectionUid, entry);
    } catch (err) {
      console.error(`[mount:${collectionUid}] could not check for changes made while opening:`, err);
    }
  }

  // The cache only saves time: when it cannot be used, every file is parsed.
  async #readCache(collectionPath, files) {
    try {
      const { unchanged, changed, removed } = await this.#getIndex().status(collectionPath, files);
      const entries = unchanged.length > 0 ? this.#getIndex().entries(collectionPath) : new Map();
      const state = new Map(unchanged.map(({ relativePath }) => [relativePath, entries.get(relativePath)]));
      return { state, changed, removed };
    } catch (err) {
      console.error('[mount] could not read the file cache:', err);
      return { state: new Map(), changed: files, removed: [] };
    }
  }

  #writeCache(collectionPath, parsed, removed) {
    const index = this.#getIndex();
    try {
      index.transaction(() => {
        for (const result of parsed) {
          if (!result.error) index.stage(collectionPath, result);
        }
        for (const relativePath of removed) index.unstage(collectionPath, relativePath);
      });
    } catch (err) {
      console.error('[mount] could not write the file cache:', err);
    }
  }

  #getIndex() {
    if (!this.#index) this.#index = new FileIndex();
    return this.#index;
  }
}

module.exports = { MountManager };
