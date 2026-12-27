import http from 'http';
import { createMockServer, allowedCorsOrigin } from './server';

const mock = (method, url, body = { ok: true }, rest = {}) => ({
  uid: `${method} ${url}`,
  name: `${method} ${url}`,
  request: { method, url },
  response: { status: 200, headers: [], body: { type: 'json', content: JSON.stringify(body) }, ...rest },
  rules: { operator: 'AND', conditions: [] }
});

describe('the server of simulated responses', () => {
  let server;
  let port;
  let log;

  const start = async (responses, options = {}) => {
    log = [];
    server = createMockServer({ responses, onRequest: (entry) => log.push(entry), ...options });
    port = await server.start(0);
  };

  const call = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method, headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end(body);
  });

  afterEach(() => server?.stop());

  it('answers the saved response and tells about the request once', async () => {
    await start([mock('GET', '/users/:id', { id: 1 })]);

    const answer = await call('/users/42/?full=1');

    expect([answer.status, answer.text]).toEqual([200, '{"id":1}']);
    expect(answer.headers['content-type']).toMatch('application/json');
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ method: 'GET', path: '/users/42', matched: true, matchedMockResponseName: 'GET /users/:id', statusCode: 200 });
  });

  it('answers HEAD with the headers of GET and no body', async () => {
    await start([mock('GET', '/users')]);
    expect(await call('/users', { method: 'HEAD' })).toMatchObject({ status: 200, text: '' });
    expect(log[0]).toMatchObject({ method: 'HEAD', matched: true });
  });

  it('matches a parameter that is only part of a segment', async () => {
    await start([mock('GET', '/v:version/users')]);
    expect((await call('/v2/users')).status).toBe(200);
    expect((await call('/x2/users')).status).toBe(404);
    expect((await call('/v/users')).status).toBe(404);
  });

  it('answers an error to a status that is not a final one, instead of nothing', async () => {
    await start([mock('GET', '/early', {}, { status: 100 }), mock('GET', '/odd', {}, { status: 1000 })]);

    expect((await call('/early')).status).toBe(500);
    expect((await call('/odd')).status).toBe(500);
  });

  it('says which routes exist when none matches', async () => {
    await start([mock('GET', '/users')], { texts: { noRouteHint: () => 'Crea una' } });
    const answer = await call('/nothing');
    expect(answer.status).toBe(404);
    expect(JSON.parse(answer.text)).toMatchObject({ path: '/nothing', hint: 'Crea una', availableRoutes: ['GET /users'] });
  });

  it('answers a malformed JSON body with JSON, without an internal trace, and logs it', async () => {
    await start([mock('POST', '/users')]);

    const answer = await call('/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"name": ' });

    expect(answer.status).toBe(400);
    expect(answer.headers['content-type']).toMatch('application/json');
    expect(JSON.parse(answer.text).error).toMatch('not valid JSON');
    expect(answer.text).not.toMatch(/node_modules|at JSON/);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ method: 'POST', path: '/users', matched: false, statusCode: 400 });
  });

  it('reads the JSON body of any JSON type for the rules', async () => {
    const admin = { ...mock('POST', '/login', { role: 'admin' }), rules: { operator: 'AND', conditions: [{ target: 'body', key: '$.user', operator: 'equals', value: 'root' }] } };
    await start([mock('POST', '/login', { role: 'guest' }), admin]);

    const send = (body) => call('/login', { method: 'POST', headers: { 'Content-Type': 'application/vnd.api+json' }, body: JSON.stringify(body) });

    expect((await send({ user: 'root' })).text).toBe('{"role":"admin"}');
    expect((await send({ user: 'ana' })).text).toBe('{"role":"guest"}');
  });

  it('answers OPTIONS by itself and replaces its responses while it runs', async () => {
    await start([mock('GET', '/users')]);
    expect((await call('/users', { method: 'OPTIONS' })).status).toBe(204);

    server.setResponses([mock('GET', '/pets')]);

    expect((await call('/users')).status).toBe(404);
    expect((await call('/pets')).status).toBe(200);
    expect(server.routes()).toEqual(['GET /pets']);
    expect(server.counts()).toEqual({ routeCount: 1, exampleCount: 1 });
  });

  it('reports a response that cannot be sent instead of breaking', async () => {
    await start([mock('GET', '/bad', {}, { headers: [{ name: 'X Bad', value: '1' }] })]);
    expect((await call('/bad')).status).toBe(500);
    expect(log[0]).toMatchObject({ statusCode: 500, error: expect.any(String) });
    expect((await call('/other')).status).toBe(404);
  });

  it('says the port is taken when another server has it', async () => {
    await start([]);
    await expect(createMockServer().start(port)).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });
});

describe('the pages that may read the simulated responses', () => {
  it('are the ones served from this machine', () => {
    expect(allowedCorsOrigin('http://localhost:5173')).toBe('http://localhost:5173');
    expect(allowedCorsOrigin('http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000');
    expect(allowedCorsOrigin('http://[::1]:3000')).toBe('http://[::1]:3000');
    expect(allowedCorsOrigin('https://app.localhost')).toBe('https://app.localhost');
  });

  it('are no others', () => {
    expect(allowedCorsOrigin('https://docs.example.com')).toBe(false);
    expect(allowedCorsOrigin('null')).toBe(false);
    expect(allowedCorsOrigin('chrome-extension://abcdef')).toBe(false);
    expect(allowedCorsOrigin(undefined)).toBe(false);
  });
});
