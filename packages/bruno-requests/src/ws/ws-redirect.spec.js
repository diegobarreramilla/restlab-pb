/**
 * @jest-environment node
 */
import http from 'http';
import ws from 'ws';
import { WsClient } from './ws-client';

const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));

describe('WebSocket redirects', () => {
  let target;
  let redirecting;
  let targetPort;
  let location;
  let connection;

  beforeAll(async () => {
    target = http.createServer();
    new ws.WebSocketServer({ server: target }).on('connection', (socket) => socket.on('error', () => {}));
    targetPort = await listen(target);
    redirecting = http.createServer();
    redirecting.on('upgrade', (req, socket) => {
      if (req.url === '/end') {
        redirecting.lastHeaders = req.headers;
        socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
        return;
      }
      socket.end(`HTTP/1.1 302 Found\r\nLocation: ${location}\r\n\r\n`);
    });
    await listen(redirecting);
  });

  afterEach(() => {
    connection?.terminate();
  });

  afterAll(() => {
    [target, redirecting].forEach((server) => {
      server.closeAllConnections();
      server.close();
    });
  });

  const connect = async () => {
    connection = await new WsClient(() => {}).startConnection({
      request: {
        uid: 'r',
        url: `ws://127.0.0.1:${redirecting.address().port}/start`,
        headers: { 'Authorization': 'Bearer secret', 'Cookie': 'session=secret', 'X-Api-Key': 'secret', 'X-Other': 'kept' },
        apiKeyHeaderName: 'X-Api-Key'
      },
      collection: { uid: 'c' }
    });
  };

  it('does not send the credentials of the first host to another one', async () => {
    location = `ws://localhost:${targetPort}/`;
    const received = new Promise((resolve) => target.once('upgrade', (req) => resolve(req.headers)));
    await connect();
    const headers = await received;

    expect(headers['x-other']).toBe('kept');
    expect(headers.authorization).toBeUndefined();
    expect(headers.cookie).toBeUndefined();
    expect(headers['x-api-key']).toBeUndefined();
  });

  it('keeps them on the same host', async () => {
    location = '/end';
    await connect();
    await new Promise((resolve) => connection.once('close', resolve));

    expect(redirecting.lastHeaders).toMatchObject({ 'authorization': 'Bearer secret', 'cookie': 'session=secret', 'x-api-key': 'secret' });
  });
});
