import { describesRequests, findCodeDrift, savedRequestsOf, savedSettingsOf } from './index';

const spec = {
  'openapi': '3.0.0',
  'x-routejay-generated': true,
  'paths': {
    '/users': { get: { 'x-routejay-source': 'src/users.js:10' } },
    '/users/{userId}': { get: { 'x-routejay-source': 'src/users.js:20', 'x-routejay-incomplete': true } }
  }
};

const request = (name, method, url) => ({ uid: `uid-${name}`, name, type: 'http-request', request: { method, url } });

describe('findCodeDrift', () => {
  it('reports nothing without what was read from the project', () => {
    expect(findCodeDrift(undefined, [request('a', 'GET', '{{host}}/x')])).toEqual([]);
    expect(findCodeDrift({ projectPath: '/p', spec: null }, [request('a', 'GET', '{{host}}/x')])).toEqual([]);
  });

  it('compares the routes of the description with the requests, with where the code declares them', () => {
    const findings = findCodeDrift({ projectPath: '/p', spec }, [request('list', 'GET', '{{host}}/users')]);
    expect(findings).toEqual([{ kind: 'new-route', route: { method: 'GET', path: '/users/:userId', location: 'src/users.js:20', startUnknown: true } }]);
  });

  it('takes a route whose mount was not found as the end of a longer request path', () => {
    const items = [request('list', 'GET', '{{host}}/users'), request('one', 'GET', 'http://localhost:3000/api/users/:id')];
    const findings = findCodeDrift({ projectPath: '/p', spec }, items);
    expect(findings.map((finding) => finding.kind)).toEqual(['param-renamed']);
  });
});

describe('findCodeDrift with a server path', () => {
  it('puts the path of the description\'s server in front of its routes', () => {
    const withServer = { openapi: '3.0.0', servers: [{ url: 'http://localhost:3000/api/v1' }], paths: { '/users': { get: {} } } };
    expect(findCodeDrift({ projectPath: '/p', spec: withServer }, [request('list', 'GET', 'http://localhost:3000/api/v1/users')])).toEqual([]);
    expect(findCodeDrift({ projectPath: '/p', spec: withServer }, [request('list', 'GET', '{{host}}/users')])).toEqual([]);
  });
});

describe('savedRequestsOf', () => {
  it('keeps the folders and the saved method and URL, and nothing that changes on a send or an edit', () => {
    const items = [
      { uid: 'f', name: 'Users', type: 'folder', collapsed: true, items: [{ uid: 'r', name: 'list', type: 'http-request', request: { method: 'GET', url: '/u', headers: [] }, response: { status: 200 }, draft: { request: { url: '/x' } } }] },
      { uid: 'g', name: 'gql', type: 'graphql-request', request: { url: '/graphql' } },
      { uid: 't', name: 'tmp', type: 'http-request', isTransient: true, request: { url: '/t' } }
    ];
    expect(savedRequestsOf(items)).toEqual([{ type: 'folder', name: 'Users', items: [{ uid: 'r', name: 'list', type: 'http-request', request: { method: 'GET', url: '/u' } }] }]);
  });
});

describe('what each request sends', () => {
  const described = { openapi: '3.0.0', paths: { '/users': { post: { parameters: [{ name: 'X-Tenant', in: 'header', required: true }], requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['email'], properties: { email: { type: 'string' } } } } } } } } } };
  const create = { uid: 'r', name: 'create', type: 'http-request', request: { method: 'POST', url: '/users', params: [], headers: [{ uid: 'h', name: 'X-Key', value: 'secret', enabled: true }], body: { mode: 'json', json: '{}' } } };

  it('is compared only with a description of the project\'s own', () => {
    expect(describesRequests({ spec: described })).toBe(true);
    expect(describesRequests({ spec })).toBe(false);
    expect(describesRequests(null)).toBe(false);
  });

  it('gives the same answer from the reduced tree, which holds no header values', () => {
    const collection = { root: { request: { headers: [{ name: 'X-Tenant', value: 't', enabled: true }] } } };
    const reduced = savedRequestsOf([{ type: 'folder', name: 'Users', items: [create] }], { withContents: true });
    expect(JSON.stringify(reduced)).not.toContain('secret');
    const findings = findCodeDrift({ spec: described }, reduced, savedSettingsOf(collection));
    expect(findings).toEqual(findCodeDrift({ spec: described }, [{ type: 'folder', name: 'Users', items: [create] }], collection.root));
    expect(findings.map(({ kind, changes }) => [kind, changes])).toEqual([['contract', [{ change: 'missing', in: 'body', name: 'email' }]]]);
  });
});
