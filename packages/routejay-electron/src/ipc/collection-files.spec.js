const fs = require('node:fs');
const fsPromises = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

jest.mock('electron', () => {
  const handlers = {};
  return {
    ipcMain: {
      handle: (channel, handler) => {
        handlers[channel] = handler;
      },
      on: jest.fn(),
      emit: jest.fn(),
      _getHandler: (channel) => handlers[channel]
    },
    app: { getPath: () => require('node:os').tmpdir(), getVersion: () => '1.0.0' },
    dialog: {}
  };
});

jest.mock('../utils/constants', () => ({
  REQUEST_TYPES: ['http-request', 'graphql-request', 'grpc-request', 'ws-request']
}));

// The real one leaves a worker thread running after the tests
jest.mock('@routejay/filestore', () => {
  const actual = jest.requireActual('@routejay/filestore');
  return { ...actual, stringifyRequestViaWorker: async (request, options) => actual.stringifyRequest(request, options) };
});

const mockWatched = [];
jest.mock('../app/collection-watcher', () => ({ getAllWatcherPaths: () => mockWatched }));

const { ipcMain } = require('electron');
const { parseRequest } = require('@routejay/filestore');
const registerCollectionsIpc = require('./collection');
const { getRequestUid } = require('../cache/requestUids');

const invoke = (channel, ...args) => ipcMain._getHandler(channel)({}, ...args);
const requestFile = (name) => `meta {\n  name: ${name}\n  type: http\n  seq: 1\n}\n\nget {\n  url: https://example.com\n}\n`;

describe('renaming, moving and deleting collection files', () => {
  let collectionPath;
  let usersPath;
  let listPath;

  const inUse = () => Object.assign(new Error('EBUSY'), { code: 'EBUSY' });

  // Another program has data.csv open: no rename of its folder works, and deleting stops at that file
  const openDataFileElsewhere = () => {
    const realRm = fsPromises.rm;
    jest.spyOn(os, 'platform').mockReturnValue('win32');
    jest.spyOn(fsPromises, 'rename').mockRejectedValue(inUse());
    jest.spyOn(fsPromises, 'rm').mockImplementation(async (target, options) => {
      if (target !== path.join(usersPath, 'data.csv')) return realRm(target, options);
      await realRm(listPath, { force: true });
      throw inUse();
    });
  };

  const readUsers = () => Object.fromEntries(
    fs.readdirSync(usersPath).sort().map((name) => [name, fs.readFileSync(path.join(usersPath, name), 'utf8')])
  );

  beforeEach(() => {
    collectionPath = fs.mkdtempSync(path.join(os.tmpdir(), 'collection-files-'));
    mockWatched.splice(0, mockWatched.length, collectionPath);
    usersPath = path.join(collectionPath, 'users');
    listPath = path.join(usersPath, 'a-list.bru');
    fs.mkdirSync(usersPath);
    fs.mkdirSync(path.join(collectionPath, 'admin'));
    fs.writeFileSync(path.join(collectionPath, 'bruno.json'), '{"version":"1","name":"api","type":"collection"}');
    fs.writeFileSync(path.join(usersPath, 'folder.bru'), 'meta {\n  name: users\n}\n');
    fs.writeFileSync(path.join(usersPath, 'data.csv'), 'id');
    fs.writeFileSync(listPath, requestFile('a-list'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    registerCollectionsIpc({ webContents: { send: jest.fn() } }, {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(collectionPath, { recursive: true, force: true });
  });

  const renameUsers = () => invoke('renderer:rename-item-filename', {
    oldPath: usersPath,
    newPath: path.join(collectionPath, 'people'),
    newName: 'people',
    newFilename: 'people',
    collectionPathname: collectionPath
  });

  const renameList = (newFilename) => invoke('renderer:rename-item-filename', {
    oldPath: listPath,
    newPath: path.join(usersPath, `${newFilename}.bru`),
    newName: 'renamed',
    newFilename,
    collectionPathname: collectionPath
  });

  it('renames a folder and keeps the identity of its requests', async () => {
    const uid = getRequestUid(listPath);

    const newPath = await renameUsers();
    expect(newPath).toBe(path.join(collectionPath, 'people'));
    expect(fs.existsSync(usersPath)).toBe(false);
    expect(fs.readFileSync(path.join(newPath, 'folder.bru'), 'utf8')).toContain('name: people');
    expect(getRequestUid(path.join(newPath, 'a-list.bru'))).toBe(uid);
  });

  it.each([
    ['renaming the folder', () => renameUsers()],
    ['moving the folder', () => invoke('renderer:move-item', { targetDirname: path.join(collectionPath, 'admin'), sourcePathname: usersPath })],
    ['deleting the folder', () => invoke('renderer:delete-item', usersPath, 'folder', collectionPath)]
  ])('%s changes nothing when one of its files is open in another program', async (_action, run) => {
    const uid = getRequestUid(listPath);
    const before = readUsers();
    openDataFileElsewhere();

    await expect(run()).rejects.toMatchObject({ name: 'PathInUseError' });
    expect(readUsers()).toEqual(before);
    expect(fs.readdirSync(collectionPath).sort()).toEqual(['admin', 'bruno.json', 'users']);
    expect(fs.readdirSync(path.join(collectionPath, 'admin'))).toEqual([]);
    expect(getRequestUid(listPath)).toBe(uid);
  });

  it('does not leave a folder.bru behind when a folder without one could not be renamed', async () => {
    fs.rmSync(path.join(usersPath, 'folder.bru'));
    openDataFileElsewhere();

    await expect(renameUsers()).rejects.toMatchObject({ name: 'PathInUseError' });
    expect(Object.keys(readUsers())).toEqual(['a-list.bru', 'data.csv']);
  });

  it.each(['list', 'a-list'])('renames a request to the filename %s', async (newFilename) => {
    const uid = getRequestUid(listPath);

    const newPath = await renameList(newFilename);
    expect(Object.keys(readUsers()).sort()).toEqual([`${newFilename}.bru`, 'data.csv', 'folder.bru'].sort());
    expect(fs.readFileSync(newPath, 'utf8')).toContain('name: renamed');
    expect(getRequestUid(newPath)).toBe(uid);
  });

  it('keeps the request when its new file cannot be written', async () => {
    const before = readUsers();
    const realWrite = fsPromises.writeFile;
    jest.spyOn(fsPromises, 'writeFile').mockImplementation(async (target, ...rest) => {
      if (path.basename(target) === 'list.bru') throw Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' });
      return realWrite(target, ...rest);
    });

    await expect(renameList('list')).rejects.toMatchObject({ code: 'ENOSPC' });
    expect(readUsers()).toEqual(before);
  });

  it('deletes a folder and a request', async () => {
    await invoke('renderer:delete-item', listPath, 'http-request', collectionPath);
    expect(fs.existsSync(listPath)).toBe(false);

    await invoke('renderer:delete-item', usersPath, 'folder', collectionPath);
    expect(fs.existsSync(usersPath)).toBe(false);
  });

  describe('line endings of the files', () => {
    const toCrlf = (text) => text.replace(/\n/g, '\r\n');
    const readList = (name = 'a-list.bru') => fs.readFileSync(path.join(usersPath, name), 'utf8');
    const saveListAs = (name) => {
      const request = parseRequest(readList(), { format: 'bru' });
      return invoke('renderer:save-request', listPath, { ...request, name }, 'bru');
    };

    beforeEach(async () => {
      // What the app itself writes, so that saving changes only the line of the name
      await saveListAs('a-list');
    });

    it('saving a CRLF request changes only the edited line', async () => {
      const original = toCrlf(readList());
      fs.writeFileSync(listPath, original);

      await saveListAs('edited');

      expect(readList()).toBe(original.replace('name: a-list', 'name: edited'));
    });

    it('saving an LF request keeps it in LF', async () => {
      await saveListAs('edited');

      expect(readList()).toContain('name: edited');
      expect(readList()).not.toContain('\r');
    });

    it('renaming a CRLF request keeps its line endings', async () => {
      const original = toCrlf(readList());
      fs.writeFileSync(listPath, original);

      await renameList('renamed');

      expect(readList('renamed.bru')).toBe(original.replace('name: a-list', 'name: renamed'));
    });
  });
});
