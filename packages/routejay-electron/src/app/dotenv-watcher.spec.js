const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const dotEnvWatcher = require('./dotenv-watcher');
const { getProcessEnvVars } = require('../store/process-env');

const describeWithLinks = process.platform === 'win32' ? describe.skip : describe;

describeWithLinks('a .env that is a link', () => {
  let root;
  let collectionPath;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-watcher-'));
    collectionPath = path.join(root, 'collection');
    fs.mkdirSync(path.join(collectionPath, 'config'), { recursive: true });
  });

  afterEach(() => {
    dotEnvWatcher.closeAll();
    fs.rmSync(root, { recursive: true, force: true });
  });

  // `.env.ready` is an ordinary file: once it is reported, the link next to it has been handled as well
  const watch = (uid) => new Promise((resolve) => {
    fs.writeFileSync(path.join(collectionPath, '.env.ready'), 'READY=1');
    const reported = [];
    const send = (_channel, { filename }) => {
      reported.push(filename);
      if (filename === '.env.ready') setTimeout(() => resolve(reported), 300);
    };
    dotEnvWatcher.addCollectionWatcher({ isDestroyed: () => false, webContents: { send } }, collectionPath, uid);
  });

  it('gives scripts nothing from a file outside the collection', async () => {
    fs.writeFileSync(path.join(root, 'credentials'), 'LINKED_SECRET=stolen');
    fs.symlinkSync('../credentials', path.join(collectionPath, '.env'));

    // macOS can report `.env.ready` twice, as it was written just before the watch began
    expect(await watch('outside')).not.toContain('.env');
    expect(getProcessEnvVars('outside').LINKED_SECRET).toBeUndefined();
  });

  it('still reads a file inside the collection', async () => {
    fs.writeFileSync(path.join(collectionPath, 'config', 'local'), 'LINKED_VALUE=mine');
    fs.symlinkSync('config/local', path.join(collectionPath, '.env'));

    expect(await watch('inside')).toEqual(expect.arrayContaining(['.env', '.env.ready']));
    expect(getProcessEnvVars('inside').LINKED_VALUE).toBe('mine');
  });
});
