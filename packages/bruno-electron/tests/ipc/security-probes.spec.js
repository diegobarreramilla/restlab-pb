jest.mock('electron', () => ({ app: { getVersion: () => '1.0.0', getPath: () => '/tmp' }, ipcMain: { handle: jest.fn(), on: jest.fn() }, BrowserWindow: { getAllWindows: () => [] } }));
jest.mock('../../src/store/preferences', () => ({
  preferencesUtil: {
    shouldStoreCookies: () => true,
    shouldSendCookies: () => true,
    isSslSessionCachingEnabled: () => true,
    shouldVerifyTls: () => true,
    shouldUseCustomCaCertificate: () => false,
    getCustomCaCertificateFilePath: () => '',
    shouldKeepDefaultCaCertificates: () => true,
    getGlobalClientCertificates: () => [],
    getGlobalProxyConfig: () => ({ mode: 'off' }),
    getRequestTimeout: () => 0
  },
  getPreferences: () => ({})
}));
jest.mock('../../src/store/process-env', () => ({ getProcessEnvVars: () => ({}) }));

const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { addCookieToJar, getCookieStringForUrl } = require('../../src/utils/cookies');
const { createSecurityProbeHandlers } = require('../../src/ipc/security-probes');
const { createSecurityProbeHostsStore } = require('../../src/services/security-probes/hosts');
const {
  isLocalHostname,
  credentialVariableNames,
  otherEnvironmentVariables,
  withoutAuthentication
} = require('../../src/services/security-probes');

const listen = (handler) => new Promise((resolve) => {
  const server = http.createServer(handler);
  server.listen(0, '127.0.0.1', () => resolve(server));
});

const environment = (name, variables) => ({
  uid: name,
  name,
  variables: Object.entries(variables).map(([key, value]) => ({ uid: key, name: key, value, enabled: true, type: 'text' }))
});

const httpItem = (url, overrides = {}) => ({
  uid: 'item-1',
  type: 'http-request',
  name: 'Get user',
  pathname: '/collections/api/get-user.yml',
  request: {
    method: 'GET',
    url,
    params: [],
    headers: [{ uid: 'h1', name: 'X-Trace', value: 'keep', enabled: true }],
    body: { mode: 'none' },
    auth: { mode: 'inherit' },
    vars: { req: [], res: [] },
    script: { req: 'req.setHeader("x-from-script", "1")' },
    assertions: [],
    ...overrides
  },
  settings: { encodeUrl: false }
});

const collectionWith = (item, auth = { mode: 'bearer', bearer: { token: '{{token}}' } }) => ({
  uid: 'col-1',
  pathname: '/collections/api',
  root: { request: { auth, headers: [{ uid: 'ch', name: 'Cookie', value: 'manual={{token}}', enabled: true }] } },
  items: [item],
  brunoConfig: {}
});

describe('security probe helpers', () => {
  it('treats only this machine as local', () => {
    for (const host of ['localhost', 'api.localhost', '127.0.0.1', '127.1.2.3', '[::1]', '::1']) expect(isLocalHostname(host)).toBe(true);
    for (const host of ['example.com', '10.0.0.1', '192.168.1.5', 'localhost.example.com', '0.0.0.0']) expect(isLocalHostname(host)).toBe(false);
  });

  it('strips auth and credential headers at every level, on copies', () => {
    const folder = { type: 'folder', uid: 'f', root: { request: { auth: { mode: 'basic' }, headers: [{ name: 'X-Api-Key', value: 'k' }, { name: 'Accept', value: '*/*' }] } }, items: [] };
    const item = httpItem('http://x', { headers: [{ name: 'authorization', value: 'Bearer a' }, { name: 'Accept', value: 'json' }] });
    const collection = { ...collectionWith(item), items: [folder, item] };
    const stripped = withoutAuthentication(item, collection);

    expect(stripped.item.request.auth).toEqual({ mode: 'none' });
    expect(stripped.item.request.headers).toEqual([{ name: 'Accept', value: 'json' }]);
    expect(stripped.collection.root.request.auth).toEqual({ mode: 'none' });
    expect(stripped.collection.root.request.headers).toEqual([]);
    expect(stripped.collection.items[0].root.request.headers).toEqual([{ name: 'Accept', value: '*/*' }]);
    expect(item.request.auth).toEqual({ mode: 'inherit' });
  });

  it('takes credential variables from the auth and the credential headers, not from the rest', () => {
    expect(credentialVariableNames({ mode: 'basic', basic: { username: '{{user}}', password: '{{ pass }}' } }, { 'X-Api-Key': '{{key}}', 'Accept': '{{accept}}', 'X-Ts': '{{$timestamp}}' }).sort())
      .toEqual(['key', 'pass', 'user']);
    expect(credentialVariableNames({ mode: 'bearer', bearer: { token: '{{process.env.TOKEN}}' } }, {})).toEqual([]);
  });

  it('refuses an other-environment probe that could not differ from a normal send', () => {
    const base = { envVars: { token: 'a', id: '1' }, otherEnvVars: { token: 'b', id: '2' }, runtimeVariables: { token: 'runtime' }, requestVariableNames: new Set() };
    expect(otherEnvironmentVariables({ ...base, credentialNames: [] })).toEqual({ error: 'no-credential-variables' });
    expect(otherEnvironmentVariables({ ...base, credentialNames: ['token'], requestVariableNames: new Set(['token']) })).toEqual({ error: 'credentials-not-in-environment', names: ['token'] });
    expect(otherEnvironmentVariables({ ...base, credentialNames: ['secret'] })).toEqual({ error: 'credentials-missing-in-other-environment', names: ['secret'] });
    expect(otherEnvironmentVariables({ ...base, credentialNames: ['token'] })).toEqual({ envVars: { token: 'b', id: '1' }, runtimeVariables: {} });
  });
});

describe('security probes against a local server', () => {
  let server;
  let received;
  let baseUrl;
  let dir;
  let handlers;

  beforeAll(async () => {
    server = await listen((req, res) => {
      received.push({ url: req.url, headers: req.headers, method: req.method });
      if (req.url.startsWith('/redirect')) {
        res.writeHead(302, { 'Location': 'http://example.com/elsewhere', 'Set-Cookie': 'session=anonymous; Path=/' });
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': 'session=anonymous; Path=/' });
      res.end(JSON.stringify({ id: req.url.split('/').pop(), email: 'user@example.com' }));
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  beforeEach(() => {
    received = [];
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'security-probes-'));
    handlers = createSecurityProbeHandlers({ hostsStore: createSecurityProbeHostsStore(dir), wait: async () => {} });
    addCookieToJar('session=user-a; Path=/', `${baseUrl}/`);
  });

  afterEach(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }));

  it('sends no credential, no jar cookie and runs no script, and leaves the jar as it was', async () => {
    const item = httpItem(`${baseUrl}/users/{{id}}`);
    const result = await handlers.run({ mode: 'no-auth', item, collection: collectionWith(item), environment: environment('a', { token: 'token-a', id: '42' }) });

    expect(result).toMatchObject({ status: 200, method: 'GET', host: `127.0.0.1:${server.address().port}` });
    expect(result.size).toBeGreaterThan(0);
    expect(received).toHaveLength(1);
    expect(received[0].url).toBe('/users/42');
    expect(received[0].headers.authorization).toBeUndefined();
    expect(received[0].headers.cookie).toBeUndefined();
    expect(received[0].headers['x-from-script']).toBeUndefined();
    expect(received[0].headers['x-trace']).toBe('keep');
    expect(getCookieStringForUrl(`${baseUrl}/`)).toBe('session=user-a');
  });

  it('sends the other environment\'s credentials with the current environment\'s ids', async () => {
    const item = httpItem(`${baseUrl}/users/{{id}}`);
    const result = await handlers.run({
      mode: 'other-environment',
      item,
      collection: collectionWith(item),
      environment: environment('a', { token: 'token-a', id: '42' }),
      otherEnvironment: environment('b', { token: 'token-b', id: '7' }),
      runtimeVariables: { token: 'token-from-a-login' }
    });

    expect(result).toMatchObject({ status: 200, credentialNames: ['token'] });
    expect(received[0].url).toBe('/users/42');
    expect(received[0].headers.authorization).toBe('Bearer token-b');
    expect(received[0].headers.cookie).toBe('manual=token-b');
    expect(getCookieStringForUrl(`${baseUrl}/`)).toBe('session=user-a');
  });

  it('answers a redirect as it is, without following it or keeping its cookie', async () => {
    const item = httpItem(`${baseUrl}/redirect`);
    const result = await handlers.run({ mode: 'no-auth', item, collection: collectionWith(item), environment: environment('a', { token: 't' }) });

    expect(result.status).toBe(302);
    expect(received).toHaveLength(1);
    expect(getCookieStringForUrl(`${baseUrl}/`)).toBe('session=user-a');
  });

  it('sends nothing to a host that is not local and not declared, nor a data-changing method without confirmation', async () => {
    const remote = httpItem('http://example.com/users/1');
    await expect(handlers.run({ mode: 'no-auth', item: remote, collection: collectionWith(remote), environment: environment('a', {}) }))
      .resolves.toEqual({ error: 'host-not-declared', host: 'example.com' });

    const post = httpItem(`${baseUrl}/users`, { method: 'POST' });
    await expect(handlers.run({ mode: 'no-auth', item: post, collection: collectionWith(post), environment: environment('a', {}) }))
      .resolves.toEqual({ error: 'data-change-not-confirmed' });
    expect(received).toHaveLength(0);

    await expect(handlers.run({ mode: 'no-auth', item: post, collection: collectionWith(post), environment: environment('a', {}), allowDataChange: true }))
      .resolves.toMatchObject({ status: 200, method: 'POST' });
  });

  it('sends to a host the user declared for this collection only', async () => {
    const declared = httpItem(`http://localhost.test:${server.address().port}/users/1`);
    handlers.declareHost({ collectionPath: '/collections/other', host: 'localhost.test' });
    await expect(handlers.run({ mode: 'no-auth', item: declared, collection: collectionWith(declared), environment: environment('a', {}) }))
      .resolves.toMatchObject({ error: 'host-not-declared' });
    expect(handlers.listHosts({ collectionPath: '/collections/api' })).toEqual([]);
    expect(() => handlers.declareHost({ collectionPath: '/collections/api', host: 'bad host/path' })).toThrow('invalid-host');
  });

  it('refuses OAuth2 for another environment, so no token of the user is fetched or replaced', async () => {
    const item = httpItem(`${baseUrl}/users/1`);
    const collection = collectionWith(item, { mode: 'oauth2', oauth2: { grantType: 'client_credentials', clientId: '{{clientId}}' } });
    await expect(handlers.run({ mode: 'other-environment', item, collection, environment: environment('a', {}), otherEnvironment: environment('b', {}) }))
      .resolves.toEqual({ error: 'oauth2-not-supported' });
    expect(received).toHaveLength(0);
  });

  it('sends probes one at a time, spaced by at least the minimum interval', async () => {
    const waits = [];
    let clock = 0;
    const spaced = createSecurityProbeHandlers({ hostsStore: createSecurityProbeHostsStore(dir), now: () => clock, wait: async (ms) => {
      waits.push(ms); clock += ms;
    } });
    const item = httpItem(`${baseUrl}/users/1`);
    const params = { mode: 'no-auth', item, collection: collectionWith(item), environment: environment('a', {}) };
    await Promise.all([spaced.run(params), spaced.run(params)]);
    expect(waits).toEqual([1000, 1000]);
    expect(received).toHaveLength(2);
  });
});
