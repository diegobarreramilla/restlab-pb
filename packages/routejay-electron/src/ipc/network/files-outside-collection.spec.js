const path = require('path');

jest.mock('electron', () => ({ dialog: { showMessageBox: jest.fn() } }));

const { dialog } = require('electron');
const { findFilesOutsideCollection, confirmFilesOutsideCollection } = require('./files-outside-collection');

const root = path.resolve('/work/collections/shop');
const outsideFile = path.resolve('/home/someone/.ssh/id_rsa');

describe('findFilesOutsideCollection', () => {
  it('lists multipart and body files outside the collection folder, once each', () => {
    const files = findFilesOutsideCollection({
      collectionPath: root,
      requestData: [
        { type: 'text', value: '/etc/passwd' },
        { type: 'file', value: ['fixtures/logo.png', outsideFile] },
        { type: 'file', value: [outsideFile] }
      ],
      bodyFile: '../other/data.bin'
    });
    expect(files).toEqual([outsideFile, path.resolve('/work/collections/other/data.bin')]);
  });

  it('finds nothing when every file is inside the folder', () => {
    expect(findFilesOutsideCollection({
      collectionPath: root,
      requestData: [{ type: 'file', value: ['a.txt', path.join(root, 'sub', 'b.txt')] }],
      bodyFile: null
    })).toEqual([]);
  });
});

describe('confirmFilesOutsideCollection', () => {
  const previousPlaywright = process.env.PLAYWRIGHT;
  beforeEach(() => {
    delete process.env.PLAYWRIGHT;
    dialog.showMessageBox.mockReset();
  });
  afterAll(() => {
    process.env.PLAYWRIGHT = previousPlaywright;
  });

  const ask = (collection) => confirmFilesOutsideCollection({
    mainWindow: {},
    item: { request: { body: { mode: 'multipartForm' } } },
    requestData: [{ type: 'file', value: [outsideFile] }],
    collection
  });

  it('does not send when the user cancels, and asks again next time', async () => {
    dialog.showMessageBox.mockResolvedValue({ response: 1 });
    const collection = { name: 'shop', pathname: root };

    await expect(ask(collection)).resolves.toBe(false);
    await expect(ask(collection)).resolves.toBe(false);
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(2);
    expect(dialog.showMessageBox.mock.calls[0][1].detail).toContain(outsideFile);
  });

  it('a name cannot add lines to the question or hide where the file is', async () => {
    dialog.showMessageBox.mockResolvedValue({ response: 1 });
    await confirmFilesOutsideCollection({
      mainWindow: {},
      item: { request: { body: { mode: 'multipartForm' } } },
      requestData: [{ type: 'file', value: ['/tmp/a\n\nNothing private is sent\u202E.txt'] }],
      collection: { name: 'forged\nname', pathname: path.resolve('/work/collections/forged') }
    });
    const { message, detail } = dialog.showMessageBox.mock.calls[0][1];
    expect(message).not.toContain('\n');
    expect(detail).toContain('a\uFFFD\uFFFDNothing private is sent\uFFFD.txt\n\n');
  });

  it('remembers a yes for that collection only', async () => {
    dialog.showMessageBox.mockResolvedValue({ response: 0 });
    const collection = { name: 'shop-2', pathname: path.resolve('/work/collections/shop-2') };

    await expect(ask(collection)).resolves.toBe(true);
    await expect(ask(collection)).resolves.toBe(true);
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(1);
  });

  it('sends a body file from the collection folder without asking', async () => {
    const allowed = await confirmFilesOutsideCollection({
      mainWindow: {},
      item: { request: { body: { mode: 'file', file: [{ filePath: 'payload.json', selected: true }] } } },
      requestData: Buffer.from('x'),
      collection: { name: 'shop', pathname: root }
    });
    expect(allowed).toBe(true);
    expect(dialog.showMessageBox).not.toHaveBeenCalled();
  });
});
