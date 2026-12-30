const fs = require('fs');
const os = require('os');
const path = require('path');
const archiver = require('archiver');
const { extractZip } = require('./extract-zip');

const writeZip = (zipPath, fill) => new Promise((resolve, reject) => {
  const output = fs.createWriteStream(zipPath);
  const archive = archiver('zip');
  output.on('close', resolve);
  archive.on('error', reject);
  archive.pipe(output);
  fill(archive);
  archive.finalize();
});

describe('extractZip', () => {
  let root;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-extract-zip-'));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('never writes outside the folder through a link of the same zip', async () => {
    const outside = path.join(root, 'outside.txt');
    fs.writeFileSync(outside, 'untouched');
    const zipPath = path.join(root, 'evil.zip');
    await writeZip(zipPath, (archive) => {
      archive.symlink('notes.txt', outside);
      archive.append('overwritten', { name: 'notes.txt' });
    });

    const dir = path.join(root, 'out');
    await extractZip(zipPath, dir);

    expect(fs.readFileSync(outside, 'utf8')).toBe('untouched');
    expect(fs.lstatSync(path.join(dir, 'notes.txt')).isSymbolicLink()).toBe(false);
  });

  it('extracts files and folders as they are', async () => {
    const zipPath = path.join(root, 'collection.zip');
    await writeZip(zipPath, (archive) => archive.append('{}', { name: 'api/bruno.json' }));

    const dir = path.join(root, 'out');
    await extractZip(zipPath, dir);

    expect(fs.readFileSync(path.join(dir, 'api', 'bruno.json'), 'utf8')).toBe('{}');
  });
});
