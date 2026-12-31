/**
 * Runs the real build workers over two small packages, with a Node script in place of the app.
 */

const { afterEach, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { setTimeout: sleep } = require('timers/promises');
const { createDevWatch } = require('.');

const REPOSITORY = path.join(__dirname, '../..');
const QUIET_MS = 100;
// Long enough for several restarts, had they not been held
const HOLD_MS = 1500;

// Takes the time that `slow` says, and leaves `building` on disk while it works
const ROLLUP_CONFIG = `
const fs = require('fs');
const path = require('path');
const marker = path.join(__dirname, 'building');
module.exports = [{
  input: 'src/index.js',
  output: { file: 'dist/index.js', format: 'cjs' },
  plugins: [{
    name: 'slow',
    buildStart() { fs.writeFileSync(marker, ''); },
    async renderChunk() {
      const slow = path.join(__dirname, 'slow');
      if (fs.existsSync(slow)) await new Promise((resolve) => setTimeout(resolve, Number(fs.readFileSync(slow, 'utf8'))));
      return null;
    },
    writeBundle() { fs.rmSync(marker, { force: true }); }
  }]
}];
`;

const APP = `
const one = require('../one/dist/index.js');
const two = require('../two/dist/index.js');
console.log(JSON.stringify([one.value, two.value, require('./src/value.js')]));
setInterval(() => {}, 1000);
`;

let root;
let devWatch;
let externalBuild;
// One entry for each time the app was started: what was being built then, what it loaded and how it ended
let starts;

const file = (name) => path.join(root, 'packages', name);
const write = (name, content) => {
  fs.mkdirSync(path.dirname(file(name)), { recursive: true });
  fs.writeFileSync(file(name), content);
};
const writeValue = (name, value) => write(`${name}/src/index.js`, `export const value = '${value}';\n`);

const waitFor = async (condition, what) => {
  const limit = Date.now() + 20000;
  while (!condition()) {
    assert.ok(Date.now() < limit, `Timed out waiting for ${what}. Starts: ${JSON.stringify(starts)}`);
    await sleep(20);
  }
};
const lastLoaded = () => starts.at(-1)?.loaded?.join(' ');
const waitForApp = (values) => waitFor(() => lastLoaded() === values, `the app to load "${values}"`);

const spawnApp = () => {
  const start = { building: ['one', 'two'].filter((name) => fs.existsSync(file(`${name}/building`))) };
  if (externalBuild) start.building.push('external');
  starts.push(start);
  const app = spawn(process.execPath, ['main.js'], { cwd: file('app'), stdio: ['ignore', 'pipe', 'inherit'] });
  app.stdout.on('data', (data) => (start.loaded = JSON.parse(data)));
  app.on('exit', (code) => (start.code = code));
  return app;
};

const assertNeverStartedWhileBuilding = () => {
  assert.deepEqual(starts.flatMap(({ building }) => building), []);
  assert.deepEqual(starts.filter(({ code }) => code === 1), []);
};

beforeEach(async () => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'dev-watch-')));
  fs.symlinkSync(path.join(REPOSITORY, 'node_modules'), path.join(root, 'node_modules'), 'junction');
  starts = [];
  externalBuild = false;
  for (const name of ['one', 'two']) {
    write(`${name}/rollup.config.js`, ROLLUP_CONFIG);
    writeValue(name, 'a');
  }
  write('app/main.js', APP);
  write('app/src/value.js', 'module.exports = \'a\';\n');

  devWatch = createDevWatch({
    root,
    builtPackages: ['one', 'two'],
    sourceFolders: ['packages/app/src'],
    spawnApp,
    quietMs: QUIET_MS
  });
  await devWatch.ready;
  await waitForApp('a a a');
});

afterEach(async () => {
  await devWatch.close();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

test('the app starts once, after the first builds', () => {
  assert.equal(starts.length, 1);
  assertNeverStartedWhileBuilding();
});

test('it restarts once, after the slowest of several builds', async () => {
  write('two/slow', String(HOLD_MS));
  writeValue('one', 'b');
  writeValue('two', 'b');
  write('app/src/value.js', 'module.exports = \'b\';\n');

  await waitFor(() => fs.existsSync(file('two/building')), 'the slow build to start');
  while (fs.existsSync(file('two/building'))) {
    assert.equal(starts.length, 1);
    await sleep(20);
  }
  await waitForApp('b b b');
  assert.equal(starts.length, 2);
  assertNeverStartedWhileBuilding();
});

test('it does not restart while a package is built from another terminal', async () => {
  externalBuild = true;
  fs.rmSync(file('one/dist'), { recursive: true });
  write('app/src/value.js', 'module.exports = \'b\';\n');
  await sleep(HOLD_MS);
  write('one/dist/index.js', 'exports.value = (function () {');
  await sleep(HOLD_MS);
  assert.equal(starts.length, 1);
  assert.equal(starts[0].code, undefined, 'the running app is left alone');

  externalBuild = false;
  write('one/dist/index.js', 'exports.value = \'external\';\n');
  await waitForApp('external a b');
  assert.equal(starts.length, 2);
  assertNeverStartedWhileBuilding();
});

test('a build that leaves the same files does not restart the app', async () => {
  const content = fs.readFileSync(file('one/dist/index.js'));
  fs.rmSync(file('one/dist'), { recursive: true });
  await sleep(QUIET_MS * 3);
  write('one/dist/index.js', content);
  await sleep(HOLD_MS);
  assert.equal(starts.length, 1);
});

test('after a failed build the running app stays until the build works', async () => {
  write('one/src/index.js', 'export const value = ;');
  write('app/src/value.js', 'module.exports = \'b\';\n');
  await sleep(HOLD_MS);
  assert.equal(starts.length, 1);
  assert.equal(starts[0].code, undefined);

  writeValue('one', 'fixed');
  await waitForApp('fixed a b');
  assert.equal(starts.length, 2);
});

test('an app that failed starts again after the next change', async () => {
  write('app/src/value.js', 'throw new Error(\'expected by the test\');\n');
  await waitFor(() => starts.at(-1).code === 1, 'the app to fail');
  const failed = starts.length;
  await sleep(HOLD_MS);
  assert.equal(starts.length, failed);

  write('app/src/value.js', 'module.exports = \'fixed\';\n');
  await waitForApp('a a fixed');
});
