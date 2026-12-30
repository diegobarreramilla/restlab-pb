const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const mockApp = { version: '1.0.0' };
jest.mock('electron', () => ({
  app: { getVersion: () => mockApp.version }
}));

jest.mock('../sqlite', () => ({
  getStatements: jest.fn(),
  transaction: jest.fn()
}));

const { createDatabase } = require('@routejay/sqlite');
const { getStatements, transaction } = require('../sqlite');
const { FileIndex, statFiles } = require('./file-index');

const AN_HOUR_AGO = new Date(Date.now() - 60 * 60 * 1000);

describe('FileIndex', () => {
  let collectionPath;
  let index;
  let db;
  const request = path.join('users', 'get.bru');

  const absolute = (relativePath) => path.join(collectionPath, relativePath);
  const list = (...relativePaths) =>
    statFiles(relativePaths.map((relativePath) => ({ relativePath, absolutePath: absolute(relativePath) })));
  const write = (relativePath, content, date = AN_HOUR_AGO) => {
    fs.writeFileSync(absolute(relativePath), content);
    fs.utimesSync(absolute(relativePath), date, date);
  };
  // The clock of the file system moves in ticks (some 15 ms on Windows), and two writes in one tick share the ctime.
  const writeInAnotherTick = (relativePath, content) => {
    const ctimeOf = () => fs.statSync(absolute(relativePath), { bigint: true }).ctimeNs;
    const previous = ctimeOf();
    const deadline = Date.now() + 2000;
    do write(relativePath, content);
    while (ctimeOf() === previous && Date.now() < deadline);
  };
  const store = (relativePath, name) =>
    index.stageParsed(collectionPath, absolute(relativePath), fs.readFileSync(absolute(relativePath), 'utf8'), { name });
  const statusOf = async (...relativePaths) => {
    const status = await index.status(collectionPath, await list(...relativePaths));
    return {
      unchanged: status.unchanged.map((file) => file.relativePath),
      changed: status.changed.map((file) => file.relativePath),
      removed: status.removed
    };
  };
  // ctime cannot be set from outside, so the row is made to look stored long after the file was written
  const pretendStoredLater = () => db._db.exec('UPDATE file_index_entries SET updated_at = updated_at + 3600');

  beforeEach(() => {
    mockApp.version = '1.0.0';
    collectionPath = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-file-index-'));
    const opened = createDatabase(':memory:');
    db = opened.db;
    getStatements.mockReturnValue(opened.statements);
    transaction.mockImplementation((callback) => opened.db._transaction(callback));
    index = new FileIndex();

    fs.mkdirSync(absolute('users'));
    write(request, 'version one');
    store(request, 'One');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    db.close();
    fs.rmSync(collectionPath, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  test('gives back what was stored', () => {
    expect(index.entries(collectionPath)).toEqual(new Map([[request, { data: { name: 'One' }, raw: 'version one' }]]));
  });

  test('takes a file with the same dates and size as unchanged without reading it', async () => {
    pretendStoredLater();
    const readFile = jest.spyOn(fs.promises, 'readFile');

    expect(await statusOf(request)).toEqual({ unchanged: [request], changed: [], removed: [] });
    expect(readFile).not.toHaveBeenCalled();
  });

  test('sees a change that keeps the modification date and the size', async () => {
    pretendStoredLater();
    writeInAnotherTick(request, 'version two');

    expect((await statusOf(request)).changed).toEqual([request]);
  });

  test('sees a change made right after storing, when all the dates can be the same', async () => {
    db._db.exec(`UPDATE file_index_entries SET hash = 'hash of what was there before'`);

    expect((await statusOf(request)).changed).toEqual([request]);
  });

  test('keeps a file whose dates changed and its content did not, and does not read it again', async () => {
    pretendStoredLater();
    write(request, 'version one', new Date(AN_HOUR_AGO.getTime() + 60 * 1000));

    expect((await statusOf(request)).unchanged).toEqual([request]);

    pretendStoredLater();
    const readFile = jest.spyOn(fs.promises, 'readFile');
    expect((await statusOf(request)).unchanged).toEqual([request]);
    expect(readFile).not.toHaveBeenCalled();
  });

  test('does not use what another version of the app stored', async () => {
    pretendStoredLater();
    mockApp.version = '1.1.0';
    index = new FileIndex();

    expect((await statusOf(request)).changed).toEqual([request]);
    expect(index.entries(collectionPath).size).toBe(0);
  });

  test('compares the content of rows stored without size and change date', async () => {
    pretendStoredLater();
    db._db.exec('UPDATE file_index_entries SET size = NULL, ctime = NULL');

    expect((await statusOf(request)).unchanged).toEqual([request]);
  });

  test('tells new files and those no longer listed apart', async () => {
    write('new.bru', 'new');

    expect(await statusOf('new.bru')).toEqual({ unchanged: [], changed: ['new.bru'], removed: [request] });
  });

  test('does not store data read from a file that has been written again since', () => {
    write(request, 'version two');
    index.stageParsed(collectionPath, absolute(request), 'version one point five', { name: 'Stale' });

    expect(index.entries(collectionPath).get(request).data).toEqual({ name: 'One' });
  });

  test('ignores files outside the collection', () => {
    index.stageParsed(collectionPath, __filename, fs.readFileSync(__filename, 'utf8'), {});
    index.unstagePath(collectionPath, __filename);

    expect([...index.entries(collectionPath).keys()]).toEqual([request]);
  });

  test('forgets a file and a whole collection', () => {
    write('other.bru', 'other');
    store('other.bru', 'Other');

    index.unstagePath(collectionPath, absolute(request));
    expect([...index.entries(collectionPath).keys()]).toEqual(['other.bru']);

    index.clearCollection(collectionPath);
    expect(index.entries(collectionPath).size).toBe(0);
  });
});
