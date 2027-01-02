const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServerLogSourcesStore } = require('./sources');
const { readDockerLogs, listDockerContainers, parseDockerLines } = require('./docker');
const { readFileSince, MAX_READ_BYTES } = require('./file');
const { createServerLogCollector, MAX_LINES, REQUEST_ID_HEADER } = require('./index');
const { locateInProject, canOpenWithDefaultProgram } = require('./locate');
const { createServerLogHandlers } = require('../../ipc/server-logs');

// macOS hands out /var/…, a link to /private/var/…, and the app answers with the real path
const makeTempDir = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'server-logs-')));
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
    expect(reopened.get('/collections/a')).toEqual({ type: 'docker', container: 'api-1', requestIdHeader: false });
    expect(reopened.get('/collections/b')).toEqual({ type: 'file', path: logFile, requestIdHeader: false });

    reopened.set('/collections/a', { type: 'docker', container: 'api-1', requestIdHeader: 'yes' });
    expect(reopened.get('/collections/a').requestIdHeader).toBe(false);
    reopened.set('/collections/a', { type: 'docker', container: 'api-1', requestIdHeader: true });
    expect(reopened.get('/collections/a').requestIdHeader).toBe(true);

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
  it('keeps what arrived when docker wrote more than the buffer holds', async () => {
    const run = jest.fn().mockResolvedValue({ stdout: '2026-12-17T10:00:00.100000000Z first\n', stderr: '', truncated: true });
    const result = await readDockerLogs({ source: { container: 'api' }, since: 0, until: 1 }, run);
    expect(result).toMatchObject({ truncated: true, error: null });
    expect(result.lines.map((line) => line.text)).toEqual(['first']);
  });

  it('asks only for the window, with timestamps, and merges stdout and stderr by time', async () => {
    const run = jest.fn().mockResolvedValue({
      stdout: '2026-12-17T10:00:00.300000000Z GET /users 500\n2026-12-17T10:00:00.100000000Z start\n',
      stderr: '2026-12-17T10:00:00.200000000Z Error: boom\n    at handler (src/users.js:42:7)\n'
    });
    const since = Date.parse('2026-12-17T10:00:00.000Z');
    const until = Date.parse('2026-12-17T10:00:01.000Z');

    const { lines, error } = await readDockerLogs({ source: { container: 'api' }, since, until }, run);

    expect(run).toHaveBeenCalledWith(['logs', '--timestamps', '--since', (since / 1000).toFixed(3), '--until', (until / 1000).toFixed(3), 'api']);
    expect(error).toBeNull();
    expect(lines.map((line) => line.text)).toEqual(['start', 'Error: boom', '    at handler (src/users.js:42:7)', 'GET /users 500']);
    expect(lines.find((line) => line.text === 'Error: boom')).toMatchObject({ stream: 'stderr', time: Date.parse('2026-12-17T10:00:00.200Z') });
  });

  it('keeps the order of lines of both outputs written within the same millisecond', async () => {
    const run = jest.fn().mockResolvedValue({
      stdout: '2026-12-17T10:00:00.100300000Z second\n2026-12-17T10:00:00.100900000Z fourth\n',
      stderr: '2026-12-17T10:00:00.100100000Z first\n2026-12-17T10:00:00.100600000Z third\n'
    });
    const { lines } = await readDockerLogs({ source: { container: 'api' }, since: 0, until: 1 }, run);
    expect(lines.map((line) => line.text)).toEqual(['first', 'second', 'third', 'fourth']);
  });

  it('never runs docker for a container name that is not one', async () => {
    const run = jest.fn();
    expect(await readDockerLogs({ source: { container: '-f' }, since: 0, until: 1 }, run)).toEqual({ lines: [], error: 'invalid-source' });
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    [{ code: 'ENOENT' }, 'docker-not-found'],
    [{ stderr: 'Error response from daemon: No such container: api' }, 'container-not-found'],
    [{ stderr: 'Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?' }, 'docker-not-running'],
    [{ stderr: 'failed to connect to the docker API at unix:///var/run/docker.sock; check if the path is correct and if the daemon is running: dial unix /var/run/docker.sock: connect: no such file or directory' }, 'docker-not-running'],
    [{ stderr: 'permission denied while trying to connect to the Docker daemon socket' }, 'docker-permission-denied'],
    [{ killed: true }, 'docker-timeout'],
    [{ stderr: 'something else' }, 'docker-failed']
  ])('names the failure %#', async (failure, expected) => {
    const run = jest.fn().mockRejectedValue(Object.assign(new Error('failed'), failure));
    expect((await readDockerLogs({ source: { container: 'api' }, since: 0, until: 1 }, run)).error).toBe(expected);
  });

  it('lists running containers with the ports of this computer they answer on', async () => {
    const run = jest.fn().mockResolvedValue({
      stdout: 'api\t0.0.0.0:8080->80/tcp, [::]:8080->80/tcp, 127.0.0.1:9000-9001->9000-9001/tcp\r\ndb\t5432/tcp\n\n'
    });
    expect(await listDockerContainers(run)).toEqual({
      containers: [{ name: 'api', ports: [8080, 9000, 9001] }, { name: 'db', ports: [] }],
      error: null
    });
    expect(run).toHaveBeenCalledWith(['ps', '--format', '{{.Names}}\t{{.Ports}}']);
  });

  it('keeps a line without a timestamp, at the time of the line before it', () => {
    const time = Date.parse('2026-12-17T10:00:00.000Z');
    expect(parseDockerLines('plain line\r\n2026-12-17T10:00:00Z first\r\ncontinued\r\n', 'stdout')).toEqual([
      { time: null, exact: null, stream: 'stdout', text: 'plain line' },
      { time, exact: time, stream: 'stdout', text: 'first' },
      { time, exact: time, stream: 'stdout', text: 'continued' }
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

  it('says the file cannot be read instead of failing the whole read', () => {
    const file = path.join(dir, 'api.log');
    fs.writeFileSync(file, 'line\n');
    const openSync = jest.spyOn(fs, 'openSync').mockImplementation(() => {
      throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    });
    try {
      expect(readFileSince(file, 0)).toEqual({ lines: [], truncated: false, error: 'file-unreadable' });
    } finally {
      openSync.mockRestore();
    }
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

    const { markId, requestIdHeader } = collector.mark('/c', 'req-1');
    fs.appendFileSync(file, 'during\n');
    const result = await collector.collect(markId);

    expect(requestIdHeader).toBeNull();
    expect(result.lines.map((line) => line.text)).toEqual(['during']);
    expect(result.lines[0].matched).toBeUndefined();
    expect((await collector.collect(markId)).error).toBe('mark-not-found');
  });

  it('asks docker for the window from just before the mark to the answer', async () => {
    let clock = 10_000;
    const readDocker = jest.fn().mockResolvedValue({ lines: [{ time: 10_100, stream: 'stdout', text: 'GET /' }], error: null });
    const collector = createServerLogCollector({ sources: storeWith('/c', { type: 'docker', container: 'api' }), settleMs: 0, now: () => clock, readers: { docker: readDocker } });

    const { markId } = collector.mark('/c');
    clock = 10_400;
    const result = await collector.collect(markId);

    expect(readDocker).toHaveBeenCalledWith({ source: { type: 'docker', container: 'api', requestIdHeader: false }, since: 9_750, until: 10_650 });
    expect(result.lines).toHaveLength(1);
  });

  it('keeps the newest lines and shortens very long ones', async () => {
    const many = Array.from({ length: MAX_LINES + 5 }, (_, index) => ({ time: index, stream: 'stdout', text: String(index) }));
    many[many.length - 1].text = 'y'.repeat(5000);
    const readDocker = jest.fn().mockResolvedValue({ lines: many, error: null });
    const collector = createServerLogCollector({ sources: storeWith('/c', { type: 'docker', container: 'api' }), settleMs: 0, readers: { docker: readDocker } });

    const result = await collector.collect(collector.mark('/c').markId);
    expect(result.truncated).toBe(true);
    expect(result.lines).toHaveLength(MAX_LINES);
    expect(result.lines[0].text).toBe('5');
    expect(result.lines[MAX_LINES - 1].text.endsWith('…')).toBe(true);
  });
});

describe('request id', () => {
  let dir;
  beforeEach(() => {
    dir = makeTempDir();
  });
  afterEach(() => removeDir(dir));

  it('names the header only when the source asks for it, and marks the lines that mention the id', async () => {
    const file = path.join(dir, 'api.log');
    fs.writeFileSync(file, '');
    const store = createServerLogSourcesStore(dir);
    store.set('/c', { type: 'file', path: file, requestIdHeader: true });
    const collector = createServerLogCollector({ sources: store, settleMs: 0 });

    const { markId, requestIdHeader } = collector.mark('/c', 'req-42');
    fs.appendFileSync(file, 'other request req-41\n    at other (/app/a.js:1:1)\nGET /users id=req-42\nError for req-42\n    at getUser (/app/src/users.js:42:7)\nnext request req-43\n');
    const result = await collector.collect(markId);

    expect(requestIdHeader).toBe(REQUEST_ID_HEADER);
    expect(result.matchedCount).toBe(3);
    expect(result.lines.map((line) => line.matched)).toEqual([false, false, true, true, true, false]);
  });

  it('does not look for the id when the request went out with the user\'s own header instead', async () => {
    const file = path.join(dir, 'api.log');
    fs.writeFileSync(file, '');
    const store = createServerLogSourcesStore(dir);
    store.set('/c', { type: 'file', path: file, requestIdHeader: true });
    const collector = createServerLogCollector({ sources: store, settleMs: 0 });

    const { markId } = collector.mark('/c', 'req-42');
    fs.appendFileSync(file, 'GET /users id=req-42\n');
    const result = await collector.collect(markId, { requestIdSent: false });

    expect(result.matchedCount).toBe(0);
    expect(result.lines[0].matched).toBeUndefined();
  });
});

describe('locating a reported file in the project', () => {
  let dir;
  beforeEach(() => {
    dir = makeTempDir();
    fs.mkdirSync(path.join(dir, 'src', 'routes'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'src', 'routes', 'users.js'), '');
  });
  afterEach(() => removeDir(dir));

  it('maps a container path to the same file in the project', () => {
    expect(locateInProject(dir, '/app/src/routes/users.js')).toBe(path.join(dir, 'src', 'routes', 'users.js'));
    expect(locateInProject(dir, 'C:\\build\\src\\routes\\users.js')).toBe(path.join(dir, 'src', 'routes', 'users.js'));
  });

  it('does not follow a link inside the project to a file outside it', () => {
    const outsideDir = makeTempDir();
    try {
      fs.writeFileSync(path.join(outsideDir, 'secret.js'), '');
      fs.symlinkSync(outsideDir, path.join(dir, 'linked'), 'junction');
      expect(locateInProject(dir, '/app/linked/secret.js')).toBeNull();
    } finally {
      removeDir(outsideDir);
    }
  });

  it('answers nothing outside the project or for a file it does not have', () => {
    const outside = path.join(path.dirname(dir), 'secret.txt');
    expect(locateInProject(dir, '../secret.txt')).toBeNull();
    expect(locateInProject(dir, outside)).toBeNull();
    expect(locateInProject(dir, '/app/src/missing.js')).toBeNull();
    expect(locateInProject('relative/project', 'users.js')).toBeNull();
  });
});

describe('server log IPC handlers', () => {
  it('opens nothing for a collection with no linked project', async () => {
    const projectLinks = { get: jest.fn().mockReturnValue(null) };
    const openFile = jest.fn();
    const showInFolder = jest.fn();
    const handlers = createServerLogHandlers({ sources: {}, collector: {}, projectLinks, openFile, showInFolder });
    await expect(handlers.openLocation({ collectionPath: '/c', reportedPath: '/etc/passwd' })).resolves.toBe(false);
    expect(projectLinks.get).toHaveBeenCalledWith('/c');
    expect(openFile).not.toHaveBeenCalled();
    expect(showInFolder).not.toHaveBeenCalled();
  });
  it('opens only a file located inside the folder linked to the collection', async () => {
    const dir = makeTempDir();
    try {
      const filePath = path.join(dir, 'src', 'route.js');
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, '');
      const openFile = jest.fn().mockResolvedValue('');
      const showInFolder = jest.fn();
      const handlers = createServerLogHandlers({ sources: {}, collector: {}, projectLinks: { get: () => dir }, openFile, showInFolder, platform: 'linux' });

      await expect(handlers.openLocation({ collectionPath: '/c', reportedPath: '/app/src/route.js' })).resolves.toBe(true);
      expect(openFile).toHaveBeenCalledWith(filePath);
      expect(showInFolder).not.toHaveBeenCalled();
      await expect(handlers.openLocation({ collectionPath: '/c', reportedPath: '/etc/passwd' })).resolves.toBe(false);
      expect(openFile).toHaveBeenCalledTimes(1);
    } finally {
      removeDir(dir);
    }
  });

  it('shows in its folder a file the system would run, or could not open, instead of opening it', async () => {
    const dir = makeTempDir();
    try {
      fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
      for (const name of ['route.js', 'deploy.sh', 'view.ts']) fs.writeFileSync(path.join(dir, 'src', name), '');
      const openFile = jest.fn().mockResolvedValue('');
      const showInFolder = jest.fn();
      const make = (platform) => createServerLogHandlers({ sources: {}, collector: {}, projectLinks: { get: () => dir }, openFile, showInFolder, platform });

      await make('win32').openLocation({ collectionPath: '/c', reportedPath: '/app/src/route.js' });
      await make('linux').openLocation({ collectionPath: '/c', reportedPath: '/app/src/deploy.sh' });
      expect(openFile).not.toHaveBeenCalled();
      expect(showInFolder.mock.calls).toEqual([[path.join(dir, 'src', 'route.js')], [path.join(dir, 'src', 'deploy.sh')]]);

      openFile.mockResolvedValue('No application is associated');
      await make('linux').openLocation({ collectionPath: '/c', reportedPath: '/app/src/view.ts' });
      expect(openFile).toHaveBeenCalledWith(path.join(dir, 'src', 'view.ts'));
      expect(showInFolder).toHaveBeenLastCalledWith(path.join(dir, 'src', 'view.ts'));
    } finally {
      removeDir(dir);
    }
  });

  it('opens with the default program only source files no system runs, and JavaScript outside Windows', () => {
    for (const platform of ['win32', 'darwin', 'linux']) {
      expect(canOpenWithDefaultProgram('/p/src/users.ts', platform)).toBe(true);
      expect(canOpenWithDefaultProgram('/p/src/Users.Java', platform)).toBe(true);
      for (const file of ['/p/app.py', '/p/app.rb', '/p/init.lua', '/p/build.groovy', '/p/view.jsx', '/p/run.bat', '/p/run.command', '/p/app.desktop', '/p/Makefile']) {
        expect(canOpenWithDefaultProgram(file, platform)).toBe(false);
      }
    }
    expect(canOpenWithDefaultProgram('/p/src/users.js', 'darwin')).toBe(true);
    expect(canOpenWithDefaultProgram('/p/src/users.mjs', 'linux')).toBe(true);
    expect(canOpenWithDefaultProgram('C:\\p\\src\\users.JS', 'win32')).toBe(false);
  });

  it('requires a collection path and answers an unknown mark with an error, not a throw', async () => {
    const handlers = createServerLogHandlers({ sources: { get: jest.fn(), set: jest.fn() }, collector: { mark: jest.fn(), collect: jest.fn() }, projectLinks: { get: jest.fn() }, listContainers: jest.fn() });
    expect(() => handlers.getSource({})).toThrow('A collection path is required');
    expect(() => handlers.mark({ collectionPath: 42 })).toThrow('A collection path is required');
    expect(await handlers.collect({ markId: undefined })).toMatchObject({ error: 'mark-not-found' });
  });

  it('takes a log file only from its own dialog, and lets the renderer change only the other settings of it', async () => {
    const dir = makeTempDir();
    try {
      const sources = createServerLogSourcesStore(dir);
      const chosen = path.join(dir, 'api.log');
      const chooseFile = jest.fn().mockResolvedValueOnce(chosen).mockResolvedValueOnce(null);
      const handlers = createServerLogHandlers({ sources, collector: {}, projectLinks: {}, chooseFile });

      expect(() => handlers.setSource({ collectionPath: '/c', source: { type: 'file', path: '/home/me/.bash_history' } })).toThrow('invalid-source');
      expect(await handlers.chooseLogFile({ collectionPath: '/c', requestIdHeader: true })).toEqual({ type: 'file', path: chosen, requestIdHeader: true });
      expect(handlers.setSource({ collectionPath: '/c', source: { type: 'file', path: chosen, requestIdHeader: false } }).requestIdHeader).toBe(false);
      expect(() => handlers.setSource({ collectionPath: '/c', source: { type: 'file', path: '/etc/shadow' } })).toThrow('invalid-source');

      // Cancelling the dialog keeps what was there.
      expect(await handlers.chooseLogFile({ collectionPath: '/c' })).toEqual({ type: 'file', path: chosen, requestIdHeader: false });
    } finally {
      removeDir(dir);
    }
  });
});
