const { afterEach, beforeEach, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Builds } = require('./builds');

let folder;
let output;
let source;
let builds;

const build = (task = 'main', extra = {}) => {
  builds.handle('one', { type: 'start' });
  builds.handle('one', { type: 'task-start', task, at: Date.now() + 1, typesOnly: false, ...extra });
};
const finish = (task = 'main') => {
  builds.handle('one', { type: 'task-end', task, outputs: [{ path: output, isCode: true }], sources: [source] });
  builds.handle('one', { type: 'end' });
};

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'dev-watch-'));
  output = path.join(folder, 'index.js');
  source = path.join(folder, 'source.js');
  fs.writeFileSync(output, 'module.exports = 1;');
  fs.writeFileSync(source, 'export default 1;');
  builds = new Builds(['one']);
});

afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

test('the app waits for the first build', () => {
  assert.match(builds.blockedBy(), /building one/);
  build();
  assert.match(builds.blockedBy(), /building one/);
  finish();
  assert.equal(builds.blockedBy(), null);
});

test('the end of one task does not count as the end of the build', () => {
  build('first');
  builds.handle('one', { type: 'task-end', task: 'first', outputs: [], sources: [] });
  assert.match(builds.blockedBy(), /building one/);
});

test('a failed task holds the app until that same task is built', () => {
  build('first');
  builds.handle('one', { type: 'task-error', task: 'first', message: 'no' });
  builds.handle('one', { type: 'end' });
  assert.match(builds.blockedBy(), /build of one failed/);

  build('second');
  finish('second');
  assert.match(builds.blockedBy(), /build of one failed/);

  build('first');
  finish('first');
  assert.equal(builds.blockedBy(), null);
});

test('a failure in the types alone does not hold the app', () => {
  build();
  finish();
  build('types', { typesOnly: true });
  builds.handle('one', { type: 'task-error', task: 'types', message: 'no' });
  builds.handle('one', { type: 'end' });
  assert.equal(builds.blockedBy(), null);
});

test('a missing, empty or half-written file holds the app', () => {
  build();
  finish();
  fs.rmSync(output);
  assert.match(builds.blockedBy(), /files of one are not complete/);
  fs.writeFileSync(output, '');
  assert.match(builds.blockedBy(), /not complete/);
  fs.writeFileSync(output, 'module.exports = function () { return');
  assert.match(builds.blockedBy(), /not complete/);
  fs.writeFileSync(output, 'module.exports = 2;');
  assert.equal(builds.blockedBy(), null);
});

test('a source changed after its build started holds the app', () => {
  build();
  finish();
  const { startedAt } = builds.packages.get('one').tasks.get('main');
  while (Date.now() <= startedAt + 1);
  fs.writeFileSync(source, 'export default 2;');
  const now = new Date();
  fs.utimesSync(source, now, now);
  assert.match(builds.blockedBy(), /one changed and has to be built again/);
});

test('a package built elsewhere holds the app while its files are missing', () => {
  const missing = path.join(folder, 'missing.js');
  builds = new Builds([], { two: [missing] });
  assert.match(builds.blockedBy(), /files of two are not complete/);
  fs.writeFileSync(missing, 'module.exports = 1;');
  assert.equal(builds.blockedBy(), null);
});
