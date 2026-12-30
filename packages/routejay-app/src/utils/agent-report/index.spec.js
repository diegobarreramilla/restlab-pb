import { collectAgentReportInput, collectVariables } from './index';

const collection = { name: 'shop', pathname: '/collections/shop' };

const projectRoutes = {
  spec: {
    'openapi': '3.0.3',
    'x-routejay-generated': true,
    'paths': { '/users/{id}': { get: { 'responses': {}, 'x-routejay-source': 'src/routes/users.js:4' } } }
  }
};

describe('collectAgentReportInput', () => {
  it('takes the request as it was sent, the response, the failure, the server lines of this request and the route', () => {
    const item = {
      name: 'user',
      draft: { request: { method: 'GET', url: '{{host}}/users/7' } },
      request: { method: 'GET', url: '{{host}}/users/7' },
      requestUid: 'send-2',
      requestSentUid: 'send-2',
      requestSent: { method: 'GET', url: 'http://127.0.0.1:3000/users/7', headers: { Authorization: 'Bearer secret' }, data: undefined },
      response: { status: 403, statusText: 'Forbidden', duration: 12, headers: { 'content-type': 'application/json' }, data: { error: 'boom' } },
      serverLogs: { status: 'done', matchedCount: 1, truncated: false, error: null, lines: [{ text: 'other', matched: false }, { text: 'GET /users/7 q1', matched: true }] }
    };

    expect(collectAgentReportInput({ item, collection, projectRoutes })).toEqual({
      collectionName: 'shop',
      requestName: 'user',
      hasUnsavedChanges: true,
      request: { method: 'GET', url: 'http://127.0.0.1:3000/users/7', headers: { Authorization: 'Bearer secret' }, body: undefined },
      response: { status: 403, statusText: 'Forbidden', durationMs: 12, headers: { 'content-type': 'application/json' }, body: '{"error":"boom"}' },
      failureKind: 'forbidden',
      serverLogs: { lines: [{ text: 'GET /users/7 q1', matched: true }], onlyThisRequest: true, truncated: false, error: null },
      route: { method: 'GET', path: '/users/:id', location: 'src/routes/users.js:4' }
    });
  });

  it('describes a request that never left as it is written, and a failure without a response', () => {
    const item = {
      name: 'broken',
      request: {
        method: 'POST',
        url: 'http://127.0.0.1:1/',
        headers: [{ name: 'Accept', value: '*/*', enabled: true }, { name: 'X-Off', value: '1', enabled: false }],
        body: { mode: 'json', json: '{"a":1}' }
      },
      response: { error: 'connect ECONNREFUSED 127.0.0.1:1' }
    };
    const input = collectAgentReportInput({ item, collection, projectRoutes: { projectPath: null } });

    expect(input.request).toEqual({ method: 'POST', url: 'http://127.0.0.1:1/', headers: [{ name: 'Accept', value: '*/*', enabled: true }], body: '{"a":1}', sent: false });
    expect(input.response).toEqual({ error: 'connect ECONNREFUSED 127.0.0.1:1' });
    expect(input.failureKind).toBe('connection-refused');
    expect(input.serverLogs).toBeNull();
    expect(input.route).toBeNull();
    expect(input.hasUnsavedChanges).toBe(false);
  });

  it('has no failure kind for a status Routejay does not explain', () => {
    const item = { name: 'r', request: { method: 'GET', url: '/' }, response: { status: 501, headers: {} } };
    expect(collectAgentReportInput({ item, collection }).failureKind).toBeNull();
  });

  it('leaves out server lines still being read', () => {
    const item = { name: 'r', request: { method: 'GET', url: '/' }, serverLogs: { status: 'collecting', lines: [] } };
    expect(collectAgentReportInput({ item, collection }).serverLogs).toBeNull();
  });
});

describe('collectAgentReportInput, what it leaves to the main process', () => {
  it('does not pair a send that failed before leaving with an earlier send of the request', () => {
    const item = {
      name: 'r',
      request: { method: 'GET', url: 'http://{{host}}/now' },
      requestUid: 'send-2',
      requestSentUid: 'send-1',
      requestSent: { method: 'GET', url: 'http://127.0.0.1/before', headers: {} },
      response: { error: 'Invalid URL' }
    };
    expect(collectAgentReportInput({ item, collection }).request).toEqual({ method: 'GET', url: 'http://{{host}}/now', headers: [], body: '', sent: false });
  });

  it('turns form rows into names and values, so a field can be hidden by its name', () => {
    const rows = [
      { name: 'user', value: 'ann', enabled: true },
      { name: 'password', value: 'hunter2', enabled: true },
      { name: 'old', value: 'x', enabled: false },
      { name: 'avatar', value: ['/home/ann/me.png'], type: 'file', enabled: true }
    ];
    const formItem = (mode) => ({ name: 'r', request: { method: 'POST', url: '/', body: { mode, [mode]: rows } } });

    expect(collectAgentReportInput({ item: formItem('formUrlEncoded'), collection }).request.body).toEqual({ user: 'ann', password: 'hunter2', avatar: '[file]' });
    expect(collectAgentReportInput({ item: formItem('multipartForm'), collection }).request.body).toEqual({ user: 'ann', password: 'hunter2', avatar: '[file]' });
  });

  it('reads the GraphQL variables as JSON, so their keys can be hidden by name', () => {
    const item = { name: 'q', request: { method: 'POST', url: '/', body: { mode: 'graphql', graphql: { query: '{ me }', variables: '{"token":"abc"}' } } } };
    expect(collectAgentReportInput({ item, collection }).request.body).toEqual({ query: '{ me }', variables: { token: 'abc' } });
  });

  it('describes a binary response instead of copying it, and copies at most 100000 characters of a text one', () => {
    const binary = { name: 'r', request: { method: 'GET', url: '/' }, response: { status: 200, headers: { 'Content-Type': 'image/png' }, size: 2048, data: '\u0089PNG' } };
    expect(collectAgentReportInput({ item: binary, collection }).response).toEqual({
      status: 200, statusText: undefined, durationMs: undefined, headers: { 'Content-Type': 'image/png' }, bodyNote: 'binary content, image/png, 2048 bytes'
    });

    const huge = { name: 'r', request: { method: 'GET', url: '/' }, response: { status: 200, headers: { 'content-type': 'text/plain' }, data: 'x'.repeat(150000) } };
    expect(collectAgentReportInput({ item: huge, collection }).response.body).toHaveLength(100000);
  });
});

describe('collectVariables', () => {
  it('gives the active environments\' variables and the .env values, with their names and secret flags', () => {
    const collectionWithEnv = {
      activeEnvironmentUid: 'env-1',
      environments: [
        { uid: 'env-0', variables: [{ name: 'other', value: 'nope', secret: true, enabled: true }] },
        { uid: 'env-1', variables: [{ name: 'apiKey', value: 'k-123', secret: true, enabled: true }, { name: 'host', value: 'localhost', enabled: true }, { name: 'off', value: 'x', enabled: false }] }
      ],
      processEnvVariables: { DB_PASSWORD: 'pw-1' }
    };
    const globalEnvironments = { activeGlobalEnvironmentUid: 'g-1', globalEnvironments: [{ uid: 'g-1', variables: [{ name: 'token', value: 't-1', secret: false, enabled: true }] }] };

    expect(collectVariables({ collection: collectionWithEnv, globalEnvironments })).toEqual([
      { name: 'apiKey', value: 'k-123', secret: true },
      { name: 'host', value: 'localhost', secret: false },
      { name: 'token', value: 't-1', secret: false },
      { name: 'DB_PASSWORD', value: 'pw-1', secret: false }
    ]);
  });
});
