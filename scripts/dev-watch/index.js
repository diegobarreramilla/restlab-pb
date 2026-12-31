/**
 * Builds the packages, runs the app and restarts it only once every build it depends on has finished well.
 */

const { fork } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');
const { Builds } = require('./builds');
const { Supervisor } = require('./supervisor');

const APP_SOURCE = /\.(js|jsx|ts|tsx)$/;
const NOT_RUN_BY_THE_APP = /(\.(spec|test)\.[jt]sx?$)|([\\/](node_modules|__tests__)([\\/]|$))/;
// How long Rollup has to notice a change by itself before it is asked to build again
const STALE_AFTER_MS = 3000;

const hash = (content) => crypto.createHash('sha1').update(content).digest('hex');

const listSources = (directory) => fs.readdirSync(directory, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name))
  .filter((file) => APP_SOURCE.test(file) && !NOT_RUN_BY_THE_APP.test(file));

/**
 * @param {string} root
 * @param {string[]} builtPackages folders under `packages/` built here, which the app loads from `dist`
 * @param {string[]} otherPackages folders under `packages/` built here that the app does not load
 * @param {Record<string, string[]>} fixedOutputs built files the app loads from packages not built here
 * @param {string[]} sourceFolders folders the app runs without a build
 * @param {() => import('child_process').ChildProcess} spawnApp
 * @param {() => (string|null)} [blockedBy] any other reason the app cannot start now
 * @param {(name: string, child: import('child_process').ChildProcess) => void} [onWorker]
 */
const createDevWatch = ({
  root, builtPackages, otherPackages = [], fixedOutputs = {}, sourceFolders, spawnApp, blockedBy = () => null,
  onWorker = () => {}, onWorkerExit = () => {}, log = () => {}, quietMs
}) => {
  const folder = (name) => path.join(root, 'packages', name);
  const absolute = (file) => path.join(root, file);

  const builds = new Builds(builtPackages, Object.fromEntries(
    Object.entries(fixedOutputs).map(([name, files]) => [name, files.map((file) => path.join(folder(name), file))])
  ));
  const sources = sourceFolders.map(absolute);
  const workers = new Map();
  let closing = false;
  let staleSince = null;

  const fingerprint = () => {
    const files = [...builds.outputs().map((output) => output.path), ...sources.flatMap(listSources)];
    return hash(files.sort().map((file) => `${file}:${hash(fs.readFileSync(file))}`).join('\n'));
  };

  // Rollup does not see a change made while it reads a package for the first time
  const rebuildStale = () => {
    const stale = builds.stale();
    staleSince = stale.length ? (staleSince ?? Date.now()) : null;
    if (staleSince === null || Date.now() - staleSince < STALE_AFTER_MS) return;
    staleSince = null;
    stale.forEach((name) => workers.get(name).send('rebuild'));
  };

  const supervisor = new Supervisor({
    spawnApp,
    fingerprint,
    log,
    quietMs,
    blockedBy: () => {
      rebuildStale();
      return blockedBy() || builds.blockedBy();
    }
  });

  for (const name of [...builtPackages, ...otherPackages]) {
    const worker = fork(path.join(__dirname, 'build-worker.js'), [], {
      cwd: folder(name),
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      env: { ...process.env, ROLLUP_WATCH: 'true' }
    });
    workers.set(name, worker);
    onWorker(name, worker);
    worker.on('exit', (code) => !closing && onWorkerExit(name, code));
    if (!builtPackages.includes(name)) continue;
    worker.on('message', (message) => {
      builds.handle(name, message);
      supervisor.changed();
    });
  }

  // The package folder is watched, and not its `dist`, because a build from another terminal deletes `dist`
  const built = [...builtPackages, ...Object.keys(fixedOutputs)].map(folder);
  const isOutsideDist = (file) => built.some((directory) => {
    const relative = path.relative(directory, file);
    return relative && !relative.startsWith('..') && relative.split(path.sep)[0] !== 'dist';
  });
  const watchers = [
    chokidar.watch(built, { ignoreInitial: true, ignored: isOutsideDist }),
    chokidar.watch(sources, { ignoreInitial: true, ignored: NOT_RUN_BY_THE_APP })
  ];
  watchers.forEach((watcher) => watcher.on('all', () => supervisor.changed()));

  return {
    ready: Promise.all(watchers.map((watcher) => new Promise((resolve) => watcher.once('ready', resolve)))),
    /** Something outside the packages that `blockedBy` looks at has changed. */
    changed: () => supervisor.changed(),
    async close() {
      closing = true;
      workers.forEach((worker) => worker.kill());
      await Promise.all([supervisor.close(), ...watchers.map((watcher) => watcher.close())]);
    }
  };
};

module.exports = { createDevWatch };
