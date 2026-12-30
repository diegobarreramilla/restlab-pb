const http = require('http');
const { createSilentSend } = require('../../src/ipc/network/index');

const environment = (name, variables) => ({ uid: name, name, variables: Object.entries(variables).map(([key, value]) => ({ name: key, value, enabled: true })) });

const request = (fields) => ({ method: 'GET', headers: [], params: [], body: { mode: 'none' }, auth: { mode: 'none' }, script: {}, vars: {}, assertions: [], tests: '', ...fields });

describe('createSilentSend', () => {
  let server;
  let baseUrl;
  let sent;
  const send = (params) => createSilentSend({ mainWindow: { webContents: { send: (channel) => sent.push(channel) } } })({
    collection: { uid: 'silent-col', pathname: '/tmp/silent-col', name: 'silent', items: [], root: {}, routejayConfig: {} },
    ...params
  });

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/stream') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.write('data: 1\n\n');
        return;
      }
      if (req.url === '/never') return;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ url: req.url, token: req.headers['x-token'] }));
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  beforeEach(() => {
    sent = [];
  });

  it('answers with the environment it was given, runs the scripts and tells the window nothing of them', async () => {
    const item = {
      uid: 'item',
      type: 'http-request',
      request: request({
        url: '{{host}}/{{who}}',
        headers: [{ name: 'x-token', value: '{{token}}', enabled: true }],
        script: { req: 'bru.setVar("token", "from-script"); bru.setEnvVar("who", bru.getEnvVar("who") + "!");', res: 'bru.setVar("left", 1);' },
        tests: 'test("fails", () => expect(1).to.equal(2));'
      })
    };

    const response = await send({ item, environment: environment('staging', { host: baseUrl, who: 'ada' }) });

    expect(response).toMatchObject({ status: 200, data: { url: '/ada!', token: 'from-script' } });
    expect(sent.filter((channel) => channel !== 'main:cookies-update')).toEqual([]);
  });

  it('does not wait for a stream that never ends', async () => {
    const response = await send({ item: { uid: 'item', type: 'http-request', request: request({ url: `${baseUrl}/stream` }) }, environment: null });
    expect(response).toEqual({ error: 'streaming-response' });
  });

  it('says why a request could not be sent', async () => {
    const response = await send({ item: { uid: 'item', type: 'http-request', request: request({ url: 'http://127.0.0.1:1/' }) }, environment: null });
    expect(response.error).toMatch(/ECONNREFUSED/);
    expect(response.stream).toBeUndefined();
  });
});
