const fs = require('fs-extra');
const fsPromises = require('fs/promises');
const os = require('os');
const path = require('path');
const { movePath, deletePath, replaceWithNewFile } = require('./move-path');

const errorWithCode = (code) => Object.assign(new Error(code), { code });

/** The files under `dir` with their content, by relative path with forward slashes. */
const readTree = (dir) => Object.fromEntries(
  fs.readdirSync(dir, { recursive: true })
    .filter((name) => fs.statSync(path.join(dir, name)).isFile())
    .map((name) => [name.split(path.sep).join('/'), fs.readFileSync(path.join(dir, name), 'utf8')])
);

const FILES = { 'a-list.bru': 'list', 'data.csv': 'id', 'z-delete.bru': 'delete', 'admin/create.bru': 'create' };

describe('moving and deleting paths', () => {
  const realRm = fsPromises.rm;
  let workDir;
  let source;
  let destination;

  // Another program has data.csv open: Windows deletes what it can and stops there
  const openDataFileElsewhere = () => {
    jest.spyOn(os, 'platform').mockReturnValue('win32');
    jest.spyOn(fsPromises, 'rename').mockRejectedValue(errorWithCode('EPERM'));
    jest.spyOn(fsPromises, 'rm').mockImplementation(async (target, options) => {
      if (target !== path.join(source, 'data.csv')) return realRm(target, options);
      for (const name of Object.keys(FILES).filter((name) => name !== 'data.csv')) {
        await realRm(path.join(source, name), { force: true });
      }
      throw errorWithCode('EBUSY');
    });
  };

  beforeEach(() => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'move-path-'));
    source = path.join(workDir, 'users');
    destination = path.join(workDir, 'people');
    for (const [name, content] of Object.entries(FILES)) fs.outputFileSync(path.join(source, name), content);
    jest.spyOn(os, 'tmpdir').mockReturnValue(fs.mkdtempSync(path.join(workDir, 'tmp-')));
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.removeSync(workDir);
  });

  describe('movePath', () => {
    it('moves a folder and creates the missing parent', async () => {
      const nested = path.join(workDir, 'collections', 'people');
      await movePath(source, nested);

      expect(fs.existsSync(source)).toBe(false);
      expect(readTree(nested)).toEqual(FILES);
    });

    it('moves a single file', async () => {
      await movePath(path.join(source, 'data.csv'), path.join(workDir, 'data.csv'));

      expect(fs.existsSync(path.join(source, 'data.csv'))).toBe(false);
      expect(fs.readFileSync(path.join(workDir, 'data.csv'), 'utf8')).toBe('id');
    });

    it('refuses an existing destination and leaves both as they were', async () => {
      fs.outputFileSync(path.join(destination, 'mine.bru'), 'mine');

      await expect(movePath(source, destination)).rejects.toMatchObject({ name: 'AlreadyExistsError' });
      expect(readTree(source)).toEqual(FILES);
      expect(readTree(destination)).toEqual({ 'mine.bru': 'mine' });
    });

    it('refuses to move a folder into itself', async () => {
      await expect(movePath(source, path.join(source, 'admin', 'users'))).rejects.toThrow(/Cannot copy a path into itself/);
      expect(readTree(source)).toEqual(FILES);
    });

    it('tries again when the file is only in use for a moment', async () => {
      jest.spyOn(os, 'platform').mockReturnValue('win32');
      const copy = jest.spyOn(fs, 'copy');
      jest.spyOn(fsPromises, 'rename').mockRejectedValueOnce(errorWithCode('EBUSY'));

      await movePath(source, destination);
      expect(readTree(destination)).toEqual(FILES);
      expect(copy).not.toHaveBeenCalled();
    });

    it.each([
      ['the destination is on another drive', 'linux', 'EXDEV'],
      ['Windows refuses to rename a watched folder', 'win32', 'EPERM']
    ])('copies and then deletes when %s', async (_reason, platform, code) => {
      jest.spyOn(os, 'platform').mockReturnValue(platform);
      jest.spyOn(fsPromises, 'rename').mockRejectedValue(errorWithCode(code));

      await movePath(source, destination);
      expect(fs.existsSync(source)).toBe(false);
      expect(readTree(destination)).toEqual(FILES);
    });

    it('keeps every file in place when one of them is open in another program', async () => {
      openDataFileElsewhere();

      await expect(movePath(source, destination)).rejects.toMatchObject({
        name: 'PathInUseError',
        message: expect.stringContaining('users')
      });
      expect(readTree(source)).toEqual(FILES);
      expect(fs.existsSync(destination)).toBe(false);
    });

    it('keeps the source and removes the partial copy when copying fails', async () => {
      jest.spyOn(fsPromises, 'rename').mockRejectedValue(errorWithCode('EXDEV'));
      jest.spyOn(fs, 'copy').mockImplementation(async (_from, to) => {
        fs.outputFileSync(path.join(to, 'a-list.bru'), 'list');
        throw errorWithCode('ENOSPC');
      });

      await expect(movePath(source, destination)).rejects.toMatchObject({ code: 'ENOSPC' });
      expect(readTree(source)).toEqual(FILES);
      expect(fs.existsSync(destination)).toBe(false);
    });

    it('says where the copy is when the source could not be put back', async () => {
      openDataFileElsewhere();
      const realCopy = fs.copy;
      jest.spyOn(fs, 'copy').mockImplementation((from, to, options) =>
        to === source ? Promise.reject(errorWithCode('ENOSPC')) : realCopy(from, to, options));

      await expect(movePath(source, destination)).rejects.toMatchObject({
        name: 'PathNotRestoredError',
        message: expect.stringContaining(destination)
      });
      expect(readTree(destination)).toEqual(FILES);
    });

    it('does not blame an open file on systems where one does not block', async () => {
      jest.spyOn(os, 'platform').mockReturnValue('linux');
      jest.spyOn(fsPromises, 'rename').mockRejectedValue(errorWithCode('EACCES'));

      await expect(movePath(source, destination)).rejects.toMatchObject({ code: 'EACCES' });
    });

    describe('when only the casing of the name changes', () => {
      const realpath = fs.realpathSync.native;

      // On Linux "users" and "Users" are different folders, so the shared identity is simulated
      beforeEach(() => {
        destination = path.join(workDir, 'Users');
        jest.spyOn(fs.realpathSync, 'native').mockImplementation((p) =>
          p === destination ? realpath(workDir) + path.sep + 'users' : realpath(p));
      });

      it('goes through a temporary copy', async () => {
        jest.spyOn(os, 'platform').mockReturnValue('win32');
        jest.spyOn(fsPromises, 'rename').mockRejectedValue(errorWithCode('EPERM'));

        await movePath(source, destination);
        expect(readTree(destination)).toEqual(FILES);
        expect(fs.readdirSync(os.tmpdir())).toEqual([]);
      });

      it('keeps every file in place when one of them is open in another program', async () => {
        openDataFileElsewhere();

        await expect(movePath(source, destination)).rejects.toMatchObject({ name: 'PathInUseError' });
        expect(readTree(source)).toEqual(FILES);
        expect(fs.readdirSync(os.tmpdir())).toEqual([]);
      });
    });
  });

  describe('deletePath', () => {
    it.each(['linux', 'win32'])('deletes a folder on %s and leaves nothing behind', async (platform) => {
      jest.spyOn(os, 'platform').mockReturnValue(platform);

      await deletePath(source);
      expect(fs.existsSync(source)).toBe(false);
      expect(fs.readdirSync(os.tmpdir())).toEqual([]);
    });

    it('keeps the whole folder when one of its files is open in another program', async () => {
      openDataFileElsewhere();

      await expect(deletePath(source)).rejects.toMatchObject({ name: 'PathInUseError' });
      expect(readTree(source)).toEqual(FILES);
      expect(fs.readdirSync(os.tmpdir())).toEqual([]);
    });

    it('explains why a single file could not be deleted', async () => {
      openDataFileElsewhere();

      await expect(deletePath(path.join(source, 'data.csv'))).rejects.toMatchObject({ name: 'PathInUseError' });
    });
  });

  describe('replaceWithNewFile', () => {
    let oldPath;
    let newPath;

    beforeEach(() => {
      oldPath = path.join(source, 'a-list.bru');
      newPath = path.join(source, 'list.bru');
    });

    it('writes the new file and deletes the old one', async () => {
      await replaceWithNewFile(oldPath, newPath, 'renamed');

      const { 'a-list.bru': _old, ...others } = FILES;
      expect(readTree(source)).toEqual({ ...others, 'list.bru': 'renamed' });
    });

    it('leaves only the old file when it cannot be deleted', async () => {
      jest.spyOn(os, 'platform').mockReturnValue('win32');
      jest.spyOn(fsPromises, 'rm').mockImplementation(async (target, options) => {
        if (target === oldPath) throw errorWithCode('EBUSY');
        return realRm(target, options);
      });

      await expect(replaceWithNewFile(oldPath, newPath, 'renamed')).rejects.toMatchObject({ name: 'PathInUseError' });
      expect(readTree(source)).toEqual(FILES);
    });

    it('never overwrites nor deletes a file that was already there', async () => {
      await expect(replaceWithNewFile(oldPath, path.join(source, 'data.csv'), 'renamed')).rejects.toMatchObject({ code: 'EEXIST' });
      expect(readTree(source)).toEqual(FILES);
    });
  });

  // Real locks: only Windows has them
  (process.platform === 'win32' ? describe : describe.skip)('with a file open for real', () => {
    const { spawn } = require('child_process');
    const holders = [];

    const openForReal = async (pathname) => {
      const script = `$f=[IO.File]::Open('${pathname}','Open','Read','Read'); 'open'; [Console]::In.ReadLine()`;
      const holder = spawn('powershell.exe', ['-NoProfile', '-Command', script]);
      holders.push(holder);
      await new Promise((resolve) => holder.stdout.once('data', resolve));
    };

    afterEach(async () => {
      await Promise.all(holders.splice(0).map((holder) => {
        const closed = new Promise((resolve) => holder.once('close', resolve));
        holder.stdin.end('\n');
        return closed;
      }));
    });

    it('says so in seconds however deep the file is', async () => {
      const parent = path.join(workDir, 'one');
      const deep = path.join(parent, 'two', 'three');
      fs.copySync(source, path.join(deep, 'users'));
      await openForReal(path.join(deep, 'users', 'data.csv'));

      const start = Date.now();
      await expect(movePath(parent, destination)).rejects.toMatchObject({ name: 'PathInUseError' });
      expect(Date.now() - start).toBeLessThan(5000);
      expect(readTree(path.join(deep, 'users'))).toEqual(FILES);
      expect(fs.existsSync(destination)).toBe(false);
    }, 20000);

    it('neither moves nor deletes anything', async () => {
      await openForReal(path.join(source, 'data.csv'));

      await expect(movePath(source, destination)).rejects.toMatchObject({ name: 'PathInUseError' });
      await expect(deletePath(source)).rejects.toMatchObject({ name: 'PathInUseError' });
      expect(readTree(source)).toEqual(FILES);
      expect(fs.existsSync(destination)).toBe(false);
    });
  });
});
