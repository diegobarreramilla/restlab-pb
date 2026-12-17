import { collectAgentReportInput, agentReportFileName } from './index';

const collection = { name: 'shop', pathname: '/collections/shop' };

const projectRoutes = {
  spec: {
    'openapi': '3.0.3',
    'x-restlab-generated': true,
    'paths': { '/users/{id}': { get: { 'responses': {}, 'x-restlab-source': 'src/routes/users.js:4' } } }
  }
};

describe('collectAgentReportInput', () => {
  it('takes the request as it was sent, the response, the failure, the server lines of this request and the route', () => {
    const item = {
      name: 'user',
      draft: { request: { method: 'GET', url: '{{host}}/users/7' } },
      request: { method: 'GET', url: '{{host}}/users/7' },
      requestSent: { method: 'GET', url: 'http://127.0.0.1:3000/users/7', headers: { Authorization: 'Bearer secret' }, data: undefined },
      response: { status: 403, statusText: 'Forbidden', duration: 12, headers: { 'content-type': 'application/json' }, data: { error: 'boom' } },
      serverLogs: { status: 'done', matchedCount: 1, truncated: false, error: null, lines: [{ text: 'other', matched: false }, { text: 'GET /users/7 q1', matched: true }] }
    };

    expect(collectAgentReportInput({ item, collection, projectRoutes })).toEqual({
      collectionName: 'shop',
      requestName: 'user',
      hasUnsavedChanges: true,
      request: { method: 'GET', url: 'http://127.0.0.1:3000/users/7', headers: { Authorization: 'Bearer secret' }, body: undefined },
      response: { status: 403, statusText: 'Forbidden', durationMs: 12, headers: { 'content-type': 'application/json' }, body: { error: 'boom' } },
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

  it('has no failure kind for a status RestLab does not explain', () => {
    const item = { name: 'r', request: { method: 'GET', url: '/' }, response: { status: 500, headers: {} } };
    expect(collectAgentReportInput({ item, collection }).failureKind).toBeNull();
  });

  it('leaves out server lines still being read', () => {
    const item = { name: 'r', request: { method: 'GET', url: '/' }, serverLogs: { status: 'collecting', lines: [] } };
    expect(collectAgentReportInput({ item, collection }).serverLogs).toBeNull();
  });
});

describe('agentReportFileName', () => {
  it('names the file after the request', () => {
    expect(agentReportFileName({ name: 'list users' })).toBe('list users.md');
    expect(agentReportFileName({ name: '  ' })).toBe('request.md');
  });
});
