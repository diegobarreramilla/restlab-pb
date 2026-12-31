/**
 * Builds one package with Rollup in watch mode and tells the parent process what is going on.
 *
 * It does the same as `rollup -c -w`, whose only output is text for people. Here the parent gets every
 * event as a message, so it knows for certain when a build is running, has finished or has failed.
 *
 * Usage: fork('build-worker.js', [], { cwd: <package folder> })
 */

const path = require('path');
const { createRequire } = require('module');
const chokidar = require('chokidar');

const CONFIG_FILE = path.resolve('rollup.config.js');
const packageRequire = createRequire(CONFIG_FILE);
const rollup = packageRequire('rollup');
const { loadConfigFile } = packageRequire('rollup/loadConfigFile');

const send = (message) => process.connected && process.send(message);

let watcher = null;

const start = async () => {
  await watcher?.close();
  send({ type: 'reset' });

  const { options, warnings } = await loadConfigFile(CONFIG_FILE, { watch: true }, true);
  // What each task of the config has written since it started
  let written = [];
  let task = null;

  for (const config of options) {
    config.plugins = [...config.plugins, {
      name: 'dev-watch-outputs',
      writeBundle(output, bundle) {
        // The app loads the CommonJS files only: neither the ES modules nor the types can stop it from starting
        if (output.format !== 'cjs') return;
        const directory = path.resolve(output.dir || path.dirname(output.file));
        for (const { fileName, type } of Object.values(bundle)) {
          if (/\.(map|d\.ts)$/.test(fileName)) continue;
          written.push({ path: path.join(directory, fileName), isCode: type === 'chunk' });
        }
      }
    }];
  }

  watcher = rollup.watch(options);
  watcher.on('event', (event) => {
    switch (event.code) {
      case 'START':
        send({ type: 'start' });
        break;
      case 'BUNDLE_START':
        written = [];
        task = event.output.join('|');
        send({ type: 'task-start', task, at: Date.now(), typesOnly: event.output.every((file) => file.endsWith('.d.ts')) });
        break;
      case 'BUNDLE_END':
        warnings.flush();
        send({ type: 'task-end', task, outputs: written, sources: event.result.watchFiles });
        console.log(`built ${event.output.map((file) => path.relative('', file)).join(', ')} in ${event.duration}ms`);
        break;
      case 'ERROR':
        warnings.flush();
        send({ type: 'task-error', task, message: event.error.message });
        console.error(event.error.stack || event.error.message);
        break;
      case 'END':
        send({ type: 'end' });
        break;
    }
    event.result?.close();
  });
};

let starting = Promise.resolve();
const restart = () => {
  starting = starting.then(start).catch((error) => {
    console.error(error);
    send({ type: 'task-error', task: CONFIG_FILE, message: error.message });
    send({ type: 'end' });
  });
};

restart();
chokidar.watch(CONFIG_FILE, { ignoreInitial: true }).on('change', restart);
process.on('message', (message) => message === 'rebuild' && restart());
// Ctrl+C reaches every process of the terminal: the parent is the one that ends this
process.on('SIGINT', () => {});
// Without its parent it has nothing to do
process.on('disconnect', () => process.exit());
