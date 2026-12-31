const fs = require('fs-extra');
const fsPromises = require('fs/promises');
const os = require('os');
const path = require('path');
const { removeWithRetry } = require('./filesystem');

const inUse = () => Object.assign(new Error('EBUSY'), { code: 'EBUSY' });

describe('removeWithRetry', () => {
  const realRm = fsPromises.rm;
  let workDir;
  let target;

  beforeEach(() => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'remove-with-retry-'));
    target = path.join(workDir, 'users');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.removeSync(workDir);
  });

  const addFile = (...names) => {
    const pathname = path.join(target, ...names);
    fs.outputFileSync(pathname, 'content');
    return pathname;
  };

  it('deletes a folder with everything in it', async () => {
    addFile('one', 'two', 'deep.bru');
    addFile('list.bru');

    await removeWithRetry(target);
    expect(fs.readdirSync(workDir)).toEqual([]);
  });

  it('accepts a path that does not exist', async () => {
    await expect(removeWithRetry(target)).resolves.toBeUndefined();
  });

  it('deletes a link and keeps the folder it points to', async () => {
    const kept = path.join(workDir, 'kept');
    fs.outputFileSync(path.join(kept, 'mine.bru'), 'mine');
    fs.mkdirSync(target);
    fs.symlinkSync(kept, path.join(target, 'link'), 'junction');

    await removeWithRetry(target);
    expect(fs.existsSync(target)).toBe(false);
    expect(fs.readdirSync(kept)).toEqual(['mine.bru']);
  });

  it('waits for a file that is in use only for a moment', async () => {
    addFile('list.bru');
    jest.spyOn(fsPromises, 'rm').mockRejectedValueOnce(inUse());

    await removeWithRetry(target);
    expect(fs.existsSync(target)).toBe(false);
  });

  it('gives up in the same time however deep the file in use is', async () => {
    const locked = addFile('one', 'two', 'three', 'data.csv');
    const rm = jest.spyOn(fsPromises, 'rm').mockImplementation(async (pathname, options) => {
      // Deleting a folder that holds the file fails just as deleting the file does
      if (locked.startsWith(pathname)) throw inUse();
      return realRm(pathname, options);
    });

    const start = Date.now();
    await expect(removeWithRetry(target)).rejects.toMatchObject({ code: 'EBUSY' });
    expect(Date.now() - start).toBeLessThan(3000);
    expect(rm.mock.calls.every(([pathname]) => pathname === locked)).toBe(true);
  });

  // A folder that cannot be written to stands for the file in use, which only Windows has. Root ignores permissions
  const canDenyDeletion = process.platform !== 'win32' && process.getuid() !== 0;
  (canDenyDeletion ? it : it.skip)('deletes nothing more once it has failed', async () => {
    for (let i = 0; i < 2000; i++) addFile('a', `${i}.bru`);
    const lockedDir = path.dirname(addFile('locked', 'data.csv'));
    fs.chmodSync(lockedDir, 0o555);

    const countFiles = () => fs.readdirSync(target, { recursive: true }).length;
    try {
      await expect(removeWithRetry(target)).rejects.toMatchObject({ code: 'EACCES' });
      const left = countFiles();
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(countFiles()).toBe(left);
    } finally {
      fs.chmodSync(lockedDir, 0o755);
    }
  });
});
