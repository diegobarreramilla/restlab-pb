jest.mock('electron', () => ({
  app: { getPath: jest.fn(() => require('node:os').tmpdir()), getVersion: () => '0.0.0-test' }
}));

jest.mock('../sqlite', () => ({
  getStatements: jest.fn(),
  transaction: jest.fn()
}));

const mockPoolRun = jest.fn();
jest.mock('../pool', () => ({
  JobType: { ParseFile: 'parse-file' },
  getPool: () => ({ run: mockPoolRun }),
  destroyPool: jest.fn(async () => {})
}));

const mockGetEnvSecrets = jest.fn(() => []);
jest.mock('../../store/env-secrets', () => jest.fn(() => ({ getEnvSecrets: mockGetEnvSecrets })));
jest.mock('../../utils/encryption', () => ({
  ...jest.requireActual('../../utils/encryption'),
  decryptStringSafe: (value) => ({ success: true, value })
}));

const mockCloseForCollection = jest.fn();
jest.mock('../../ipc/network/ws-event-handlers', () => ({
  getWsClient: () => ({ closeForCollection: mockCloseForCollection })
}));

const mockRemoveWatcher = jest.fn();
const mockAddWatcher = jest.fn();
jest.mock('../../app/collection-watcher', () => ({
  addWatcher: (...args) => mockAddWatcher(...args),
  addTempDirectoryWatcher: jest.fn(),
  removeWatcher: (...args) => mockRemoveWatcher(...args)
}));

jest.mock('../../cache/requestUids', () => ({
  getRequestUid: (collectionPath, relativePath) => `${collectionPath}:${relativePath}`
}));

const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');
const { createDatabase } = require('@routejay/sqlite');
const { getStatements, transaction } = require('../sqlite');
const parseFile = require('../pool/jobs/parse-file');
const { MountManager } = require('./manager');

let db;
let directories = [];

const requestNamed = (name) => `meta {\n  name: ${name}\n  type: http\n  seq: 1\n}\n\nget {\n  url: https://example.com\n}\n`;

const createCollection = (files = {}, config = { 'bruno.json': '{"version":"1","name":"Test","type":"collection"}' }) => {
  const collectionPath = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-mount-'));
  directories.push(collectionPath);
  for (const [relativePath, content] of Object.entries({ ...config, ...files })) {
    const absolutePath = path.join(collectionPath, relativePath);
    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    fs.writeFileSync(absolutePath, content);
  }
  return collectionPath;
};

const openCollection = async (manager, collectionPath, options = {}) => {
  const emit = { tree: jest.fn(), loading: jest.fn(), config: jest.fn() };
  directories.push(await manager.mount({ win: {}, collectionPath, collectionUid: 'col-1', routejayConfig: {}, emit, ...options }));
  return emit;
};

const lastTree = (emit) => emit.tree.mock.calls.at(-1)[0];
const namesIn = (items) => items.map(({ name }) => name).sort();

beforeEach(() => {
  const opened = createDatabase(':memory:');
  db = opened.db;
  getStatements.mockReturnValue(opened.statements);
  transaction.mockImplementation((callback) => opened.db._transaction(callback));
  mockPoolRun.mockReset().mockImplementation(async (type, args) => parseFile(args));
  mockAddWatcher.mockReset();
  mockGetEnvSecrets.mockReset().mockReturnValue([]);
});

afterEach(() => {
  jest.restoreAllMocks();
  db.close();
  for (const directory of directories) {
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
  directories = [];
});

const mountCollection = async (manager, collectionUid = 'col-1') => {
  const collectionPath = createCollection();
  const win = {};
  const emit = { tree: jest.fn(), loading: jest.fn(), config: jest.fn() };
  await manager.mount({
    win,
    collectionPath,
    collectionUid,
    routejayConfig: {},
    emit
  });
  return { collectionPath, win };
};

describe('MountManager.unmount', () => {
  beforeEach(() => {
    mockCloseForCollection.mockReset();
    mockRemoveWatcher.mockReset();
  });

  it('closes websocket connections even when the collection was never v2-mounted', async () => {
    const manager = new MountManager();

    await manager.unmount('col-1');

    expect(mockCloseForCollection).toHaveBeenCalledWith('col-1');
    expect(mockRemoveWatcher).not.toHaveBeenCalled();
  });

  it('removes the watcher when unmounting a mounted collection', async () => {
    const manager = new MountManager();
    const { collectionPath, win } = await mountCollection(manager);

    await manager.unmount('col-1');

    expect(mockCloseForCollection).toHaveBeenCalledWith('col-1');
    expect(mockRemoveWatcher).toHaveBeenCalledWith(collectionPath, win, 'col-1');
  });

  it('still removes the watcher if closeForCollection throws', async () => {
    mockCloseForCollection.mockImplementation(() => {
      throw new Error('ws down');
    });
    const manager = new MountManager();
    const { collectionPath, win } = await mountCollection(manager);

    await expect(manager.unmount('col-1')).resolves.toBeUndefined();
    expect(mockRemoveWatcher).toHaveBeenCalledWith(collectionPath, win, 'col-1');
  });
});

describe('MountManager.mount', () => {
  it('parses a small collection without the pool, and takes it from the cache the next time', async () => {
    const collectionPath = createCollection({ 'get.bru': requestNamed('Get') });

    const first = await openCollection(new MountManager(), collectionPath);
    expect(namesIn(lastTree(first).items)).toEqual(['Get']);
    expect(mockPoolRun).not.toHaveBeenCalled();

    db._db.exec(`UPDATE file_index_entries SET data = replace(data, 'Get', 'From the cache')`);
    const second = await openCollection(new MountManager(), collectionPath);
    expect(namesIn(lastTree(second).items)).toEqual(['From the cache']);
  });

  it('parses in the pool when there are many files', async () => {
    const files = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`r${i}.bru`, requestNamed(`R${i}`)]));

    const emit = await openCollection(new MountManager(), createCollection(files));

    expect(lastTree(emit).items).toHaveLength(201);
    expect(mockPoolRun).toHaveBeenCalledTimes(202);
  });

  it('opens the collection when the database cannot be used', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const unavailable = () => {
      throw new Error('database unavailable');
    };
    getStatements.mockReturnValue({ execute: unavailable });
    transaction.mockImplementation(unavailable);

    const emit = await openCollection(new MountManager(), createCollection({ 'get.bru': requestNamed('Get') }));

    expect(namesIn(lastTree(emit).items)).toEqual(['Get']);
    expect(emit.loading).toHaveBeenLastCalledWith(false);
  });

  it('loads what the watcher would: own format only, no root mocks folder, empty folders included', async () => {
    const collectionPath = createCollection({
      'get.bru': requestNamed('Get'),
      'docker-compose.yml': 'services: {}',
      'ci.yaml': 'on: push',
      'mocks/data.bru': requestNamed('Mock'),
      'nested/mocks/data.bru': requestNamed('Nested'),
      'ignored/data.bru': requestNamed('Ignored')
    });
    fs.mkdirSync(path.join(collectionPath, 'empty'));
    fs.mkdirSync(path.join(collectionPath, 'environments'));

    const emit = await openCollection(new MountManager(), collectionPath, { routejayConfig: { ignore: ['ignored'] } });

    expect(namesIn(lastTree(emit).items)).toEqual(['Get', 'empty', 'nested']);
  });

  it('opens a collection holding a folder that cannot be read', async () => {
    const collectionPath = createCollection({ 'get.bru': requestNamed('Get'), 'locked/hidden.bru': requestNamed('Hidden') });
    const readdirSync = fs.readdirSync;
    jest.spyOn(fs, 'readdirSync').mockImplementation((directory, ...args) => {
      if (directory === path.join(collectionPath, 'locked')) throw new Error('EACCES: permission denied');
      return readdirSync(directory, ...args);
    });

    const emit = await openCollection(new MountManager(), collectionPath);

    expect(namesIn(lastTree(emit).items)).toEqual(['Get']);
  });

  it('keeps a file that cannot be parsed in the tree when the window reloads', async () => {
    const manager = new MountManager();
    const collectionPath = createCollection({ 'broken.bru': 'meta {\n  name: Broken\n  type: http\n}\n\nget {' });

    const first = await openCollection(manager, collectionPath);
    const second = await openCollection(manager, collectionPath);

    expect(lastTree(first).items).toHaveLength(1);
    expect(lastTree(first).items[0].error).toBeTruthy();
    expect(namesIn(lastTree(second).items)).toEqual(namesIn(lastTree(first).items));
    expect(lastTree(second).items[0].error.message).toBe(lastTree(first).items[0].error.message);
  });

  it('gives secrets the type of their variable', async () => {
    mockGetEnvSecrets.mockReturnValue([{ name: 'retries', value: '3' }]);
    const collectionPath = createCollection(
      {
        'environments/local.yml': 'name: local\nvariables:\n  - secret: true\n    name: retries\n    type: number\n'
      },
      { 'opencollection.yml': 'opencollection: 1.0.0\ninfo:\n  name: Test\n' }
    );

    const emit = await openCollection(new MountManager(), collectionPath);

    expect(lastTree(emit).environments[0].variables[0]).toMatchObject({ name: 'retries', secret: true, value: 3 });
  });

  it('passes the workspace on to the watcher', async () => {
    await openCollection(new MountManager(), createCollection(), { workspacePathname: '/workspace' });

    expect(mockAddWatcher.mock.calls[0][6]).toMatchObject({ ignoreInitial: true, workspacePathname: '/workspace' });
  });

  it('loads again when files changed before the watcher was ready, and only then', async () => {
    const collectionPath = createCollection({ 'get.bru': requestNamed('Get') });
    const emit = await openCollection(new MountManager(), collectionPath);
    const { onReady } = mockAddWatcher.mock.calls[0][6];

    await onReady();
    expect(emit.tree).toHaveBeenCalledTimes(1);

    fs.writeFileSync(path.join(collectionPath, 'late.bru'), requestNamed('Late'));
    await onReady();
    expect(emit.tree).toHaveBeenCalledTimes(2);
    expect(namesIn(lastTree(emit).items)).toEqual(['Get', 'Late']);
  });
});
