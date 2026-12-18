import { findDrift, splitRequestUrl } from './index';

const request = (name: string, method: string, url: string) => ({
  uid: `uid-${name}`,
  name,
  type: 'http-request',
  request: { method, url }
});

const folder = (name: string, items: any[]) => ({ uid: `uid-${name}`, name, type: 'folder', items });

const route = (method: string, path: string, location?: string) => ({ method, path, ...(location ? { location } : {}) });

const summary = (findings: any[]) =>
  findings.map((finding) => [finding.kind, finding.request?.name ?? null, finding.route ? `${finding.route.method} ${finding.route.path}` : null]);

describe('splitRequestUrl', () => {
  it('separates the server from the path', () => {
    expect(splitRequestUrl('https://api.test/v1/users?x=1')).toEqual({ base: 'https://api.test', path: '/v1/users' });
    expect(splitRequestUrl('{{host}}/users/:id')).toEqual({ base: '{{host}}', path: '/users/:id' });
    expect(splitRequestUrl('{{host}}')).toEqual({ base: '{{host}}', path: '' });
  });
});

describe('findDrift', () => {
  const routes = [
    route('GET', '/users', 'src/users.js:10'),
    route('GET', '/users/:id', 'src/users.js:20'),
    route('POST', '/users', 'src/users.js:30')
  ];

  it('finds nothing when every request has its route and every route a request', () => {
    const items = [
      request('list', 'GET', '{{host}}/users'),
      request('one', 'GET', '{{host}}/users/:id'),
      request('create', 'POST', '{{host}}/users')
    ];
    expect(findDrift(routes, items)).toEqual([]);
  });

  it('accepts literal values and variables where the route has a parameter', () => {
    const items = [
      request('list', 'GET', 'http://localhost:3000/users?page=2'),
      request('one', 'GET', 'http://localhost:3000/users/42'),
      request('create', 'POST', 'http://localhost:3000/users/'),
      request('other', 'GET', 'http://localhost:3000/users/{{userId}}')
    ];
    expect(findDrift(routes, items)).toEqual([]);
  });

  it('reports nothing without routes', () => {
    expect(findDrift([], [request('list', 'GET', '{{host}}/users')])).toEqual([]);
  });

  it('reports a route with no request', () => {
    const items = [request('list', 'GET', '{{host}}/users'), request('one', 'GET', '{{host}}/users/:id')];
    expect(summary(findDrift(routes, items))).toEqual([['new-route', null, 'POST /users']]);
    expect(findDrift(routes, items)[0].route?.location).toBe('src/users.js:30');
  });

  it('reports a request whose route is gone', () => {
    const items = [...routes.map((r, i) => request(`r${i}`, r.method, `{{host}}${r.path}`)), request('old', 'GET', '{{host}}/accounts')];
    expect(summary(findDrift(routes, items))).toEqual([['missing-route', 'old', null]]);
  });

  it('reports a method that changed', () => {
    const changed = [route('GET', '/users'), route('PATCH', '/users/:id')];
    const items = [request('list', 'GET', '{{host}}/users'), request('update', 'PUT', '{{host}}/users/:id')];
    expect(summary(findDrift(changed, items))).toEqual([['method-changed', 'update', 'PATCH /users/:id']]);
  });

  it('does not take a route that already has a request with its method as a method change', () => {
    const items = [request('list', 'GET', '{{host}}/users'), request('one', 'GET', '{{host}}/users/:id'), request('create', 'POST', '{{host}}/users'), request('drop', 'DELETE', '{{host}}/users')];
    expect(summary(findDrift(routes, items))).toEqual([['missing-route', 'drop', null]]);
  });

  it('reports a renamed path parameter', () => {
    const renamed = [route('GET', '/users/{userId}')];
    const findings = findDrift(renamed, [request('one', 'GET', '{{host}}/users/:id')]);
    expect(summary(findings)).toEqual([['param-renamed', 'one', 'GET /users/{userId}']]);
    expect(findings[0].params).toEqual([{ from: 'id', to: 'userId' }]);
  });

  it('reports a route that was most likely renamed', () => {
    const renamed = [route('GET', '/api/members/:id'), route('GET', '/api/users')];
    const items = [request('one', 'GET', 'http://localhost:3000/api/people/:id'), request('list', 'GET', 'http://localhost:3000/api/users')];
    expect(summary(findDrift(renamed, items))).toEqual([['route-renamed', 'one', 'GET /api/members/:id']]);
  });

  it('does not call two unrelated paths a rename', () => {
    const items = [request('one', 'GET', '{{host}}/users/:id')];
    expect(summary(findDrift([route('GET', '/orders/:id')], items))).toEqual([
      ['missing-route', 'one', null],
      ['new-route', null, 'GET /orders/:id']
    ]);
  });

  it('prefers the literal route to the one with a parameter', () => {
    const both = [route('GET', '/users/me'), route('GET', '/users/:id')];
    const items = [request('me', 'GET', '{{host}}/users/me')];
    expect(summary(findDrift(both, items))).toEqual([['new-route', null, 'GET /users/:id']]);
  });

  it('lets a variable base carry the first part of the path', () => {
    const prefixed = [route('GET', '/api/v1/users')];
    expect(findDrift(prefixed, [request('list', 'GET', '{{api}}/users')])).toEqual([]);
  });

  it('does not let a variable base stand for a word before a parameter', () => {
    expect(summary(findDrift([route('GET', '/users/:id')], [request('old', 'GET', '{{host}}/accounts')]))).toEqual([
      ['missing-route', 'old', null],
      ['new-route', null, 'GET /users/:id']
    ]);
  });

  it('does not let a written-out host skip part of the path', () => {
    const prefixed = [route('GET', '/api/v1/users')];
    expect(summary(findDrift(prefixed, [request('list', 'GET', 'http://localhost:3000/users')])).map(([kind]) => kind)).toEqual(['missing-route', 'new-route']);
  });

  it('leaves out requests to other services', () => {
    const items = [
      request('list', 'GET', '{{host}}/users'),
      request('one', 'GET', '{{host}}/users/:id'),
      request('create', 'POST', '{{host}}/users'),
      request('weather', 'GET', 'https://weather.example/today')
    ];
    expect(findDrift(routes, items)).toEqual([]);
  });

  it('checks only local or variable bases when no request fits', () => {
    const items = [request('weather', 'GET', 'https://weather.example/today'), request('mine', 'GET', '{{host}}/old')];
    expect(summary(findDrift([route('GET', '/users')], items))).toEqual([
      ['missing-route', 'mine', null],
      ['new-route', null, 'GET /users']
    ]);
  });

  it('walks folders, names them in order and skips other request types', () => {
    const items = [
      folder('Users', [folder('Admin', [request('old', 'GET', '{{host}}/legacy')])]),
      { uid: 'g', name: 'gql', type: 'graphql-request', request: { method: 'POST', url: '{{host}}/graphql' } },
      { uid: 't', name: 'tmp', type: 'http-request', isTransient: true, request: { method: 'GET', url: '{{host}}/tmp' } }
    ];
    const findings = findDrift([route('GET', '/users')], items);
    expect(summary(findings)).toEqual([['missing-route', 'old', null], ['new-route', null, 'GET /users']]);
    expect(findings[0].request?.folders).toEqual(['Users', 'Admin']);
  });

  it('takes a route with an unknown start as the end of the request path', () => {
    const partial = [{ method: 'GET', path: '/users/:userId', startUnknown: true }];
    const findings = findDrift(partial, [request('one', 'GET', 'http://localhost:3000/api/v1/users/:id')]);
    expect(summary(findings)).toEqual([['param-renamed', 'one', 'GET /users/:userId']]);
    expect(findings[0].params).toEqual([{ from: 'id', to: 'userId' }]);
  });

  it('still needs the whole route when its start is known: a path one segment longer is a rename', () => {
    expect(summary(findDrift([route('GET', '/users')], [request('list', 'GET', 'http://localhost:3000/api/users')]))).toEqual([['route-renamed', 'list', 'GET /users']]);
  });

  it('does not let a root route with an unknown start stand for every path', () => {
    const partial = [{ method: 'GET', path: '/', startUnknown: true }, { method: 'GET', path: '/users', startUnknown: true }];
    const items = [request('list', 'GET', 'http://localhost:3000/api/users'), request('gone', 'GET', 'http://localhost:3000/api/accounts')];
    expect(summary(findDrift(partial, items))).toEqual([['missing-route', 'gone', null]]);
  });

  it('finds a changed method and a rename on routes with an unknown start', () => {
    const partial = [{ method: 'PATCH', path: '/users/:userId', startUnknown: true }, { method: 'GET', path: '/members/:id/orders', startUnknown: true }];
    const items = [request('update', 'PUT', 'http://localhost:3000/api/users/:userId'), request('orders', 'GET', 'http://localhost:3000/api/users/:id/orders')];
    expect(summary(findDrift(partial, items))).toEqual([
      ['method-changed', 'update', 'PATCH /users/:userId'],
      ['route-renamed', 'orders', 'GET /members/:id/orders']
    ]);
  });

  it('checks requests to this machine under another base than the one that matched', () => {
    const items = [request('list', 'GET', '{{host}}/users'), request('gone', 'GET', 'http://127.0.0.1:4000/accounts'), request('other', 'GET', '{{weather}}/today')];
    expect(summary(findDrift([route('GET', '/users')], items))).toEqual([['missing-route', 'gone', null]]);
  });

  it('counts every spelling of this machine when no request fits', () => {
    const items = ['http://127.0.0.1:3000/a', 'http://[::1]:3000/b', 'localhost:3000/c'].map((url, i) => request(`r${i}`, 'GET', url));
    expect(summary(findDrift([route('GET', '/users')], items)).map(([kind]) => kind)).toEqual(['missing-route', 'missing-route', 'missing-route', 'new-route']);
  });

  it('matches several requests to the same route', () => {
    const items = [request('a', 'GET', '{{host}}/users/1'), request('b', 'GET', '{{host}}/users/2')];
    expect(findDrift([route('GET', '/users/:id')], items)).toEqual([]);
  });

  it('takes a request without a method as GET', () => {
    const items = [{ uid: 'u', name: 'bare', type: 'http-request', request: { url: '{{host}}/users' } }];
    expect(findDrift([route('GET', '/users')], items)).toEqual([]);
  });

  it('reads a malformed escape as it is written', () => {
    expect(findDrift([route('GET', '/files/%E0')], [request('odd', 'GET', '{{host}}/files/%E0')])).toEqual([]);
  });

  it('does not call a rename a change of two segments or one under another method', () => {
    const items = [request('two', 'GET', '{{host}}/api/people/:id/x'), request('verb', 'DELETE', '{{host}}/api/people/:id')];
    expect(summary(findDrift([route('GET', '/api/members/:id')], items)).map(([kind]) => kind)).toEqual(['missing-route', 'missing-route', 'new-route']);
  });

  it('does not guess a changed method when two routes could be the new one', () => {
    const both = [route('PATCH', '/users/:id'), route('DELETE', '/users/:id')];
    expect(summary(findDrift(both, [request('update', 'PUT', '{{host}}/users/:id')]))).toEqual([
      ['missing-route', 'update', null],
      ['new-route', null, 'PATCH /users/:id'],
      ['new-route', null, 'DELETE /users/:id']
    ]);
  });

  it('takes HEAD and OPTIONS as answered on any path the project has', () => {
    const items = [request('list', 'GET', '{{host}}/users'), request('head', 'HEAD', '{{host}}/users'), request('cors', 'OPTIONS', '{{host}}/users'), request('gone', 'HEAD', '{{host}}/old')];
    expect(summary(findDrift([route('GET', '/users')], items))).toEqual([['missing-route', 'gone', null]]);
  });

  it('covers every route that fits a request equally well', () => {
    const twins = [route('GET', '/users/{id}'), route('GET', '/users/{userId}')];
    expect(summary(findDrift(twins, [request('one', 'GET', '{{host}}/users/1')]))).toEqual([]);
  });

  it('lets a catch-all at the end of a route take the rest of the path', () => {
    const files = [route('GET', '/files/{wildcard}'), route('GET', '/assets/*'), route('GET', '/docs/{*path}')];
    const items = [request('a', 'GET', '{{host}}/files/a/b'), request('b', 'GET', '{{host}}/assets/x.png'), request('c', 'GET', '{{host}}/docs/guide/intro')];
    expect(findDrift(files, items)).toEqual([]);
    expect(summary(findDrift([route('GET', '/files/{wildcard}')], [request('a', 'GET', '{{host}}/files')])).map(([kind]) => kind)).toEqual(['route-renamed']);
  });

  it('does not take another service as this API after a match made only through parameters', () => {
    const items = [request('health', 'GET', 'http://localhost:3000/health'), request('repo', 'GET', 'https://other.example/acme'), request('posts', 'GET', 'https://other.example/acme/posts')];
    expect(summary(findDrift([route('GET', '/:slug'), route('GET', '/health')], items))).toEqual([]);
  });

  it('takes another host as this API once a request to it matched a route by a word', () => {
    const items = [request('one', 'GET', 'https://staging.example/users/1'), request('posts', 'GET', 'https://staging.example/posts')];
    expect(summary(findDrift([route('GET', '/users/:id')], items))).toEqual([['missing-route', 'posts', null]]);
  });

  it('does not call a rename two paths that share only the start every route has', () => {
    const items = [request('list', 'GET', '{{h}}/api/users'), request('export', 'GET', '{{h}}/api/users/export')];
    expect(summary(findDrift([route('GET', '/api/users'), route('GET', '/api/orders/:id')], items))).toEqual([
      ['missing-route', 'export', null],
      ['new-route', null, 'GET /api/orders/:id']
    ]);
  });

  it('picks the route with more words in common as the rename', () => {
    const routes2 = [route('GET', '/api/v2/orders'), route('GET', '/api/v2/users/:id/orders')];
    expect(summary(findDrift(routes2, [request('orders', 'GET', '{{h}}/api/v1/users/:id/orders')]))).toEqual([
      ['route-renamed', 'orders', 'GET /api/v2/users/:id/orders'],
      ['new-route', null, 'GET /api/v2/orders']
    ]);
  });

  it('lets a variable base carry the start of a path that goes on with a parameter', () => {
    expect(findDrift([route('GET', '/api/:tenant/users')], [request('list', 'GET', '{{h}}/acme/users')])).toEqual([]);
  });

  it('finds a rename through a variable base that carries the start of the path', () => {
    expect(summary(findDrift([route('GET', '/api/members/:id')], [request('one', 'GET', '{{api}}/people/:id')]))).toEqual([
      ['missing-route', 'one', null],
      ['new-route', null, 'GET /api/members/:id']
    ]);
    expect(summary(findDrift([route('GET', '/api/v1/members/:id/orders')], [request('one', 'GET', '{{api}}/people/:id/orders')]))).toEqual([
      ['route-renamed', 'one', 'GET /api/v1/members/:id/orders']
    ]);
  });

  it('compares words without case and ignores a trailing slash', () => {
    expect(findDrift([route('get', '/Users/')], [request('list', 'GET', '{{host}}/users')])).toEqual([]);
  });

  it('ignores requests without a URL', () => {
    expect(summary(findDrift([route('GET', '/users')], [request('empty', 'GET', '  ')]))).toEqual([['new-route', null, 'GET /users']]);
  });
});
