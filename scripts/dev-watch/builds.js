/**
 * What is known about the builds the app depends on, and whether the app can start with them.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const modifiedAt = (file) => {
  try {
    return Math.floor(fs.statSync(file).mtimeMs);
  } catch {
    return null;
  }
};

const isPackageSource = (file) => path.isAbsolute(file) && !/[\\/](node_modules|dist)[\\/]/.test(file);

class Builds {
  /**
   * @param {string[]} watched packages with a build worker, whose messages arrive through `handle`
   * @param {Record<string, string[]>} fixed files the app needs from packages without a worker, by package
   */
  constructor(watched, fixed = {}) {
    this.packages = new Map(watched.map((name) => [name, { building: true, tasks: new Map() }]));
    this.fixed = fixed;
    // Hash of every file already known to be whole, by path
    this.whole = new Map();
  }

  handle(name, message) {
    const state = this.packages.get(name);
    const task = state.tasks.get(message.task);

    switch (message.type) {
      case 'reset':
        state.tasks.clear();
        state.building = true;
        break;
      case 'start':
        state.building = true;
        break;
      case 'task-start':
        state.tasks.set(message.task, {
          outputs: [], sources: [], ...task, startedAt: message.at, typesOnly: message.typesOnly, status: 'building'
        });
        break;
      case 'task-end':
        Object.assign(task, { status: 'built', outputs: message.outputs, sources: message.sources.filter(isPackageSource) });
        break;
      case 'task-error':
        // Rollup does not run a failed task again until its files change, so the failure stays noted here
        state.tasks.set(message.task, { outputs: [], sources: [], ...task, status: 'failed', error: message.message });
        break;
      case 'end':
        state.building = false;
        break;
    }
  }

  /** Packages whose sources changed after their last build started: that build does not count. */
  stale() {
    const now = Date.now();
    return [...this.packages].filter(([, { building, tasks }]) => !building && [...tasks.values()].some(
      ({ status, startedAt, sources }) => status === 'built' && sources.some((file) => {
        const time = modifiedAt(file);
        return time === null || (time > startedAt && time <= now);
      })
    )).map(([name]) => name);
  }

  outputs() {
    const built = [...this.packages].flatMap(([name, { tasks }]) =>
      [...tasks.values()].flatMap(({ outputs }) => outputs.map((output) => ({ ...output, name }))));
    const fixed = Object.entries(this.fixed).flatMap(([name, files]) => files.map((file) => ({ path: file, isCode: true, name })));
    return [...built, ...fixed];
  }

  /**
   * Why the app cannot start now, or null when it can. A build started in another terminal sends no
   * messages, but it empties `dist` first, so its packages are not whole until it has written every file.
   */
  blockedBy() {
    const packages = [...this.packages];

    const building = packages.filter(([, state]) => state.building).map(([name]) => name);
    if (building.length) return `building ${building.join(', ')}`;

    const failed = packages.filter(([, { tasks }]) => [...tasks.values()].some((task) => task.status === 'failed' && !task.typesOnly));
    if (failed.length) return `the build of ${failed.map(([name]) => name).join(', ')} failed`;

    const stale = this.stale();
    if (stale.length) return `${stale.join(', ')} changed and has to be built again`;

    const broken = new Set(this.outputs().filter((output) => !this.isWhole(output)).map(({ name }) => name));
    if (broken.size) return `the built files of ${[...broken].join(', ')} are not complete`;

    return null;
  }

  isWhole({ path: file, isCode }) {
    let content;
    try {
      content = fs.readFileSync(file);
    } catch {
      return false;
    }
    if (!isCode) return true;
    if (!content.length) return false;

    const hash = crypto.createHash('sha1').update(content).digest('hex');
    if (this.whole.get(file) === hash) return true;
    try {
      // A file still being written is cut short, which is not valid code
      new vm.Script(`(function () {${content}\n})`, { filename: file });
    } catch {
      return false;
    }
    this.whole.set(file, hash);
    return true;
  }
}

module.exports = { Builds };
