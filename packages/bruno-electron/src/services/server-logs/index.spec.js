const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServerLogSourcesStore } = require('./sources');
const { readDockerLogs, listDockerContainers, parseDockerLines } = require('./docker');
const { readFileSince, MAX_READ_BYTES } = require('./file');
const { createServerLogCollector, MAX_LINES } = require('./index');
const { createServerLogHandlers } = require('../../ipc/server-logs');

const makeTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'server-logs-'));
const removeDir = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });

describe('server log sources', () => {
  let dir;
  beforeEach(() => {
    dir = makeTempDir();
  });
  afterEach(() => removeDir(dir));

  it('keeps a container and a log file per collection, and forgets one when set to nothing', () => {
    const store = createServerLogSourcesStore(dir);
    const logFile = path.join(dir, 'api.log');
    store.set('/collections/a', { type: 'docker', container: 'api-1' });
    store.set('/collections/b', { type: 'file', path: logFile });

    const reopened = createServerLogSourcesStore(dir);
    expect(reopened.get('/collections/a')).toEqual({ type: 'docker', container: 'api-1' });
    expect(reopened.get('/collections/b')).toEqual({ type: 'file', path: logFile });

    reopened.set('/collections/a', null);
    expect(reopened.get('/collections/a')).toBeNull();
  });

  it('refuses a container name that could read as a docker flag, and a relative file path', () => {
    const store = createServerLogSourcesStore(dir);
    expect(() => store.set('/c', { type: 'docker', container: '--help' })).toThrow('invalid-source');
    expect(() => store.set('/c', { type: 'file', path: 'logs/api.log' })).toThrow('invalid-source');
    expect(() => store.set('/c', { type: 'process', command: 'rm -rf /' })).toThrow('invalid-source');
    expect(store.get('/c')).toBeNull();
  });

  it('ignores an entry edited by hand into something it would not have saved', () => {
    fs.writeFileSync(path.join(dir, 'server-log-sources.json'), JSON.stringify({ sources: { '/c': { type: 'docker', container: '-x' } } }));
    expect(createServerLogSourcesStore(dir).get('/c')).toBeNull();
  });
});

describe('docker logs', () => {
  it('asks only for the window, with timestamps, and merges stdout and stderr by time', async () => {
    const run = jest.fn().mockResolvedValue({
      stdout: '2026-12-17T10:00:00.300000000Z GET /users 500\n2026-12-17T10:00:00.100000000Z start\n',
      stderr: '2026-12-17T10:00:00.200000000Z Error: boom\n    at handler (src/users.js:42:7)\n'
    });
    const since = Date.parse('2026-12-17T10:00:00.000Z');
    const until = Date.parse('2026-12-17T10:00:01.000Z');

    const { lines, error } = await readDockerLogs({ container: 'api', since, until }, run);

    expect(run).toHaveBeenCalledWith(['logs', '--timestamps', '--since', (since / 1000).toFixed(3), '--until', (until / 1000).toFixed(3), 'api']);
    expect(error).toBeNull();
    expect(lines.map((line) => line.text)).toEqual(['start', 'Error: boom', '    at handler (src/users.js:42:7)', 'GET /users 500']);
    expect(lines.find((line) => line.text === 'Error: boom')).toMatchObject({ stream: 'stderr', time: Date.parse('2026-12-17T10:00:00.200Z') });
  });

  it('never runs docker for a container name that is not one', async () => {
    const run = jest.fn();
    expect(await readDockerLogs({ container: '-f', since: 0, until: 1 }, run)).toEqual({ lines: [], error: 'invalid-source' });
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: 'ENOENT' }, 'docker-not-found'],
    [{ stderr: 'Error response from daemon: No such container: api' }, 'container-not-found'],
    [{ stderr: 'Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?' }, 'docker-not-running'],
    [{ stderr: 'permission denied while trying to connect to the Docker daemon socket' }, 'docker-permission-denied'],
    [{ killed: true }, 'docker-timeout'],
    [{ stderr: 'something else' }, 'docker-failed']
  ])('names the failure %#', async (failure, expected) => {
    const run = jest.fn().mockRejectedValue(Object.assign(new Error('failed'), failure));
    expect((await readDockerLogs({ container: 'api', since: 0, until: 1 }, run)).error).toBe(expected);
  });

  it('lists running containers by name', async () => {
    const run = jest.fn().mockResolvedValue({ stdout: 'api\r\ndb\n\n' });
    expect(await listDockerContainers(run)).toEqual({ containers: ['api', 'db'], error: null });
    expect(run).toHaveBeenCalledWith(['ps', '--format', '{{.Names}}']);
  });

  it('keeps a line without a timestamp, at the time of the line before it', () => {
    expect(parseDockerLines('plain line\r\n2026-12-17T10:00:00Z first\r\ncontinued\r\n', 'stdout')).toEqual([
      { time: null, stream: 'stdout', text: 'plain line' },
      { time: Date.parse('2026-12-17T10:00:00.000Z'), stream: 'stdout', text: 'first' },
      { time: Date.parse('2026-12-17T10:00:00.000Z'), stream: 'stdout', text: 'continued' }
    ]);
  });
});

describe('log files', () => {
  let dir;
  beforeEach(() => {
    dir = makeTempDir();
  });
  afterEach(() => removeDir(dir));

  it('reads only what was written after the mark, with CRLF line ends', () => {
    const file = path.join(dir, 'api.log');
    fs.writeFileSync(file, 'old line\n');
    const offset = fs.statSync(file).size;
    fs.appendFileSync(file, 'GET /users\r\nError: boom\r\n');

    expect(readFileSince(file, offset)).toEqual({
      lines: [{ time: null, stream: 'file', text: 'GET /users' }, { time: null, stream: 'file', text: 'Error: boom' }],
      truncated: false,
      error: null
    });
  });

  it('reads from the start when the file was rotated', () => {
    const file = path.join(dir, 'api.log');
    fs.writeFileSync(file, 'new file\n');
    expect(readFileSince(file, 10_000).lines.map((line) => line.text)).toEqual(['new file']);
  });

  it('keeps only the newest part of a very large addition and drops the cut first line', () => {
    const file = path.join(dir, 'api.log');
    fs.writeFileSync(file, `${'x'.repeat(MAX_READ_BYTES)}\nlast line\n`);
    const result = readFileSince(file, 0);
    expect(result.truncated).toBe(true);
    expect(result.lines.map((line) => line.text)).toEqual(['last line']);
  });

  it('says so when the file is gone', () => {
    expect(readFileSince(path.join(dir, 'missing.log'), 0).error).toBe('file-not-found');
  });
});

describe('server log collector', () => {
  let dir;
  beforeEach(() => {
    dir = makeTempDir();
  });
  afterEach(() => removeDir(dir));

  const storeWith = (collectionPath, source) => {
    const store = createServerLogSourcesStore(dir);
    if (source) store.set(collectionPath, source);
    return store;
  };

  it('takes no mark for a collection without a source', () => {
    const collector = createServerLogCollector({ sources: storeWith('/c', null), settleMs: 0 });
    expect(collector.mark('/c')).toBeNull();
  });

  it('collects the lines a file gained between the mark and the answer, once', async () => {
    const file = path.join(dir, 'api.log');
    fs.writeFileSync(file, 'before\n');
    const collector = createServerLogCollector({ sources: storeWith('/c', { type: 'file', path: file }), settleMs: 0 });

    const markId = collector.mark('/c');
    fs.appendFileSync(file, 'during\n');
    const result = await collector.collect(markId);

    expect(result.lines.map((line) => line.text)).toEqual(['during']);
    expect(result.source).toEqual({ type: 'file', path: file });
    expect((await collector.collect(markId)).error).toBe('mark-not-found');
  });

  it('asks docker for the window from just before the mark to the answer', async () => {
    let clock = 10_000;
    const readDocker = jest.fn().mockResolvedValue({ lines: [{ time: 10_100, stream: 'stdout', text: 'GET /' }], error: null });
    const collector = createServerLogCollector({ sources: storeWith('/c', { type: 'docker', container: 'api' }), settleMs: 0, now: () => clock, readDocker });

    const markId = collector.mark('/c');
    clock = 10_400;
    const result = await collector.collect(markId);

    expect(readDocker).toHaveBeenCalledWith({ container: 'api', since: 9_750, until: 10_400 });
    expect(result.lines).toHaveLength(1);
  });

  it('keeps the newest lines and shortens very long ones', async () => {
    const many = Array.from({ length: MAX_LINES + 5 }, (_, index) => ({ time: index, stream: 'stdout', text: String(index) }));
    many[many.length - 1].text = 'y'.repeat(5000);
    const readDocker = jest.fn().mockResolvedValue({ lines: many, error: null });
    const collector = createServerLogCollector({ sources: storeWith('/c', { type: 'docker', container: 'api' }), settleMs: 0, readDocker });

    const result = await collector.collect(collector.mark('/c'));
    expect(result.truncated).toBe(true);
    expect(result.lines).toHaveLength(MAX_LINES);
    expect(result.lines[0].text).toBe('5');
    expect(result.lines[MAX_LINES - 1].text.endsWith('…')).toBe(true);
  });
});

describe('server log IPC handlers', () => {
  it('requires a collection path and answers an unknown mark with an error, not a throw', async () => {
    const handlers = createServerLogHandlers({ sources: { get: jest.fn(), set: jest.fn() }, collector: { mark: jest.fn(), collect: jest.fn() }, listContainers: jest.fn() });
    expect(() => handlers.getSource({})).toThrow('A collection path is required');
    expect(() => handlers.mark({ collectionPath: 42 })).toThrow('A collection path is required');
    expect(await handlers.collect({ markId: undefined })).toMatchObject({ error: 'mark-not-found' });
  });
});
