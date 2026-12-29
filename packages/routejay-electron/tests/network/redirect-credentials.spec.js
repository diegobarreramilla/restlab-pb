const http = require('http');

const { createSilentSend } = require('../../src/ipc/network/index');

/** A request to one host that answers with a redirect to another: what the second one gets to see. */
describe('credentials on a redirect to another host', () => {
  let first;
  let second;
  let challenge;
  let received;

  const listen = (handler) => new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

  const send = async (request, settings) => {
    await createSilentSend({ mainWindow: { webContents: { send: () => {} } } })({
      collection: { uid: 'redirect', pathname: '/tmp/redirect', name: 'redirect', items: [], root: {}, routejayConfig: {} },
      environment: null,
      item: {
        uid: 'item',
        type: 'http-request',
        request: { method: 'GET', url: `http://127.0.0.1:${first.address().port}/x`, headers: [], params: [], body: { mode: 'none' }, auth: { mode: 'none' }, script: {}, vars: {}, assertions: [], tests: '', ...request },
        settings
      }
    }).catch(() => {});
    return received;
  };
  const cookie = [{ name: 'Cookie', value: 'session=secret', enabled: true }];

  beforeAll(async () => {
    // Another name for the same machine, so another host.
    second = await listen((req, res) => {
      received.push(req.headers);
      if (challenge && !req.headers.authorization) res.writeHead(401, { 'www-authenticate': challenge });
      res.end('{}');
    });
    first = await listen((req, res) => {
      res.writeHead(302, { location: `http://localhost:${second.address().port}/y` });
      res.end();
    });
  });

  afterAll(() => {
    [first, second].forEach((server) => {
      server.closeAllConnections();
      server.close();
    });
  });

  beforeEach(() => {
    received = [];
    challenge = undefined;
  });

  it('does not send the cookies of the first host', async () => {
    const [headers] = await send({ headers: cookie });
    expect(headers).toBeDefined();
    expect(headers.cookie).toBeUndefined();
  });

  it('does not send the API key', async () => {
    const [headers] = await send({ auth: { mode: 'apikey', apikey: { key: 'X-Api-Key', value: 'secret', placement: 'header' } } }, { forwardAuthorizationHeader: false });
    expect(headers).toBeDefined();
    expect(headers['x-api-key']).toBeUndefined();
  });

  it('does not answer its digest challenge with the user and password', async () => {
    challenge = 'Digest realm="r", nonce="n", qop="auth"';
    await send({ auth: { mode: 'digest', digest: { username: 'user', password: 'secret' } } }, { forwardAuthorizationHeader: false });
    expect(received).toHaveLength(1);
    expect(received[0].authorization).toBeUndefined();
  });
});
