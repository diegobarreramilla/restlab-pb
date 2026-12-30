const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

jest.mock('electron', () => ({ dialog: { showMessageBox: jest.fn() }, app: { getPath: () => require('os').tmpdir(), getVersion: () => '1.0.0' } }));

const { dialog } = require('electron');
const { createSilentSend } = require('../../src/ipc/network/index');

const PRIVATE_KEY = 'PRIVATE-KEY-CONTENT';

/** A collection received from someone else, sent through the whole pipeline: nothing private may leave without asking. */
describe('files outside the collection on a real send', () => {
  let root;
  let privateFile;
  let server;
  let baseUrl;
  let received;
  let collectionCount = 0;
  const previousPlaywright = process.env.PLAYWRIGHT;

  const send = (request) => {
    const pathname = path.join(root, `collection-${++collectionCount}`);
    fs.mkdirSync(pathname);
    fs.writeFileSync(path.join(pathname, 'inside.txt'), 'PUBLIC');
    if (process.platform !== 'win32') fs.symlinkSync(privateFile, path.join(pathname, 'link.txt'));
    return createSilentSend({ mainWindow: { webContents: { send: () => {} } } })({
      collection: { uid: `outside-${collectionCount}`, pathname, name: 'received', items: [], root: {}, routejayConfig: {} },
      environment: { uid: 'e', name: 'e', variables: [{ name: 'home', value: path.dirname(privateFile), enabled: true }] },
      item: {
        uid: 'item',
        type: 'http-request',
        request: { method: 'POST', url: baseUrl, headers: [], params: [], auth: { mode: 'none' }, script: {}, vars: {}, assertions: [], tests: '', ...request }
      }
    });
  };
  const multipart = (value) => ({ body: { mode: 'multipartForm', multipartForm: [{ name: 'f', type: 'file', enabled: true, value: [value] }] } });

  beforeAll(async () => {
    delete process.env.PLAYWRIGHT;
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'files-outside-'));
    privateFile = path.join(root, 'id_rsa');
    fs.writeFileSync(privateFile, PRIVATE_KEY);
    server = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (chunk) => chunks.push(chunk));
      req.on('end', () => {
        received += Buffer.concat(chunks).toString();
        res.end('ok');
      });
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(() => {
    if (previousPlaywright !== undefined) process.env.PLAYWRIGHT = previousPlaywright;
    server.closeAllConnections();
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  });

  beforeEach(() => {
    received = '';
    dialog.showMessageBox = jest.fn().mockResolvedValue({ response: 1 });
  });

  const attacks = [
    ['a multipart field', () => multipart(privateFile)],
    ['a relative path', () => multipart('../id_rsa')],
    ['a variable in the path', () => multipart('{{home}}/id_rsa')],
    ['a field set by the script', () => ({
      ...multipart('inside.txt'),
      script: { req: `req.setBody([{ name: 'f', type: 'file', value: [${JSON.stringify(privateFile)}] }]);` }
    })],
    ['a body file', () => ({ body: { mode: 'file', file: [{ filePath: privateFile, selected: true }] } })],
    ['a body file its script sends on its own', () => ({
      body: { mode: 'file', file: [{ filePath: privateFile, selected: true }] },
      script: { req: `await bru.sendRequest({ url: '${baseUrl}', method: 'POST', data: Buffer.from(req.getBody()).toString() });` }
    })]
  ];
  if (process.platform !== 'win32') attacks.push(['a link inside the collection', () => multipart('link.txt')]);

  it.each(attacks)('asks before sending %s, and a no sends nothing', async (name, request) => {
    await send(request()).catch(() => {});

    expect(dialog.showMessageBox).toHaveBeenCalledTimes(1);
    expect(received).not.toContain(PRIVATE_KEY);
  });

  it('sends the file after a yes, asking once', async () => {
    dialog.showMessageBox.mockResolvedValue({ response: 0 });
    await send(multipart(privateFile));

    expect(dialog.showMessageBox).toHaveBeenCalledTimes(1);
    expect(received).toContain(PRIVATE_KEY);
  });

  it('does not ask for the files of the collection', async () => {
    await send(multipart('inside.txt'));

    expect(dialog.showMessageBox).not.toHaveBeenCalled();
    expect(received).toContain('PUBLIC');
  });
});
