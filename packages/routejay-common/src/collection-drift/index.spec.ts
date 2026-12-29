import { compareWithDescription, findDescriptionDrift, findDrift, proposeDriftFix, splitRequestUrl } from './index';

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

describe('proposeDriftFix', () => {
  // The fix for the only finding about `name`, found the way the app finds it.
  const fixFor = (routes: any[], items: any[], name: string) => {
    const finding = findDrift(routes, items).find((one) => one.request?.name === name);
    return finding ? { kind: finding.kind, fix: proposeDriftFix(finding) } : null;
  };

  it('changes the method when the method changed, keeping the URL whole', () => {
    expect(fixFor([route('PATCH', '/users/:id')], [request('edit', 'PUT', '{{host}}/users/7?full=1')], 'edit')).toEqual({
      kind: 'method-changed',
      fix: { method: 'PATCH', url: '{{host}}/users/7?full=1', params: [] }
    });
  });

  it('also gives the path parameters the route\'s names when the method changed, so nothing is left behind', () => {
    const items = [request('edit', 'PUT', '{{host}}/users/:id')];
    const fix = fixFor([route('PATCH', '/users/{userId}')], items, 'edit')?.fix;
    expect(fix).toEqual({ method: 'PATCH', url: '{{host}}/users/:userId', params: [{ from: 'id', to: 'userId' }] });
    const fixed = [{ ...items[0], request: { method: fix?.method, url: fix?.url } }];
    expect(findDrift([route('PATCH', '/users/{userId}')], fixed)).toEqual([]);
  });

  it('renames the path parameters the request names, and keeps base and query', () => {
    expect(fixFor([route('GET', '/users/{userId}/posts/{postId}')], [request('post', 'GET', 'http://localhost:3000/users/:id/posts/:postId?x=1#top')], 'post')).toEqual({
      kind: 'param-renamed',
      fix: { method: 'GET', url: 'http://localhost:3000/users/:userId/posts/:postId?x=1#top', params: [{ from: 'id', to: 'userId' }] }
    });
  });

  it('gives a renamed route its new path, keeping the values the request gave its parameters', () => {
    const routes = [route('GET', '/api/members/:memberId/orders'), route('GET', '/api/products')];
    expect(fixFor(routes, [request('one', 'GET', '{{host}}/api/people/7/orders')], 'one')?.fix).toEqual({ method: 'GET', url: '{{host}}/api/members/7/orders', params: [] });
    expect(fixFor(routes, [request('named', 'GET', '{{host}}/api/people/:id/orders')], 'named')?.fix).toEqual({
      method: 'GET',
      url: '{{host}}/api/members/:memberId/orders',
      params: [{ from: 'id', to: 'memberId' }]
    });
  });

  it('adds or drops the one segment a rename added or dropped', () => {
    const added = [route('GET', '/api/v2/users/:id/profile'), route('GET', '/api/v2/orders')];
    expect(fixFor(added, [request('profile', 'GET', '{{h}}/api/v2/users/{{uid}}')], 'profile')?.fix?.url).toBe('{{h}}/api/v2/users/{{uid}}/profile');
    const dropped = [route('POST', '/api/users/:id/activate'), route('GET', '/api/orders')];
    expect(fixFor(dropped, [request('activate', 'POST', '{{h}}/api/users/3/account/activate')], 'activate')?.fix?.url).toBe('{{h}}/api/users/3/activate');
  });

  it('keeps the start of the path a route of unknown mount point does not cover', () => {
    const finding = {
      kind: 'route-renamed' as const,
      request: { uid: 'u', name: 'n', folders: [], method: 'GET', url: '{{h}}/v1/people/5' },
      route: { method: 'GET', path: '/members/:id', startUnknown: true }
    };
    expect(proposeDriftFix(finding)).toEqual({ method: 'GET', url: '{{h}}/v1/members/5', params: [] });
  });

  it('leaves no difference for the request once each fix is applied', () => {
    const cases: [any[], any][] = [
      [[route('PATCH', '/users/{userId}'), route('GET', '/orders')], request('a', 'PUT', '{{h}}/users/:id')],
      [[route('GET', '/users/{userId}/posts/{postId}')], request('b', 'GET', 'http://localhost:3000/users/:id/posts/:postId')],
      [[route('GET', '/api/members/:memberId/orders'), route('GET', '/api/products')], request('c', 'GET', '{{h}}/api/people/:id/orders')],
      [[route('GET', '/api/v2/users/:id/profile'), route('GET', '/api/v2/orders')], request('d', 'GET', '{{h}}/api/v2/users/{{uid}}')],
      [[route('POST', '/api/users/:id/activate'), route('GET', '/api/orders')], request('e', 'POST', '{{h}}/api/users/3/account/activate')]
    ];
    for (const [routes, item] of cases) {
      const finding = findDrift(routes, [item]).find((one) => one.request?.uid === item.uid);
      const fix = finding && proposeDriftFix(finding);
      expect(fix).toBeTruthy();
      const fixed = { ...item, request: { method: fix?.method, url: fix?.url } };
      expect(findDrift(routes, [fixed]).filter((one) => one.request)).toEqual([]);
    }
  });

  it('proposes nothing for a new route, a missing route, a catch-all, or what it cannot line up', () => {
    const ref = { uid: 'u', name: 'n', folders: [], method: 'GET', url: '/a/b/c/d' };
    expect(proposeDriftFix({ kind: 'new-route', route: route('GET', '/x') })).toBeNull();
    expect(proposeDriftFix({ kind: 'missing-route', request: ref })).toBeNull();
    expect(proposeDriftFix({ kind: 'route-renamed', request: ref, route: route('GET', '/a/*') })).toBeNull();
    expect(proposeDriftFix({ kind: 'route-renamed', request: ref, route: route('GET', '/x/y') })).toBeNull();
    expect(proposeDriftFix({ kind: 'param-renamed', request: ref, route: route('GET', '/a'), params: [] })).toBeNull();
    expect(proposeDriftFix(null as any)).toBeNull();
  });

  describe('exact URLs where a path can be lined up in more than one way', () => {
    const renamed = (url: string, path: string, startUnknown = false) =>
      proposeDriftFix({
        kind: 'route-renamed',
        request: { uid: 'u', name: 'n', folders: [], method: 'GET', url },
        route: { method: 'GET', path, ...(startUnknown ? { startUnknown } : {}) }
      });
    const sameRoute = (url: string, path: string, startUnknown = false) =>
      proposeDriftFix({
        kind: 'param-renamed',
        request: { uid: 'u', name: 'n', folders: [], method: 'GET', url },
        route: { method: 'GET', path, ...(startUnknown ? { startUnknown } : {}) },
        params: []
      });

    it.each([
      ['{{h}}/users/:id', '/users/:orgId/:id', '{{h}}/users/:orgId/:id'],
      ['http://localhost:3000/api/users/:id', '/api/:tenant/users/:id', 'http://localhost:3000/api/:tenant/users/:id'],
      ['{{h}}/users/:id/posts', '/users/:userId/posts/:postId', '{{h}}/users/:userId/posts/:postId'],
      ['{{h}}/users', '/users/:id', '{{h}}/users/:id'],
      ['{{h}}/users/:id/:postId', '/users/:id', '{{h}}/users/:id'],
      ['{{api}}/people/:id/posts', '/api/v1/members/:id/posts', '{{api}}/members/:id/posts'],
      ['{{h}}/api/people/:id/posts/?x=1', '/api/members/:id/posts', '{{h}}/api/members/:id/posts/?x=1']
    ])('%s with %s -> %s', (url, path, expected) => {
      expect(renamed(url, path)?.url).toBe(expected);
    });

    it.each([
      ['a value that could be either parameter', '{{h}}/api/users/7', '/api/users/:orgId/:userId'],
      ['two values for one parameter', '{{h}}/api/users/7/3', '/api/users/:id'],
      ['a start only a variable could hold', 'http://localhost:3000/people/:id/posts', '/v1/api/members/:id/posts'],
      ['a pattern that is not a path', '{{h}}/files/:id/raw', '/files-{name}/:id/raw'],
      ['a constraint in a parameter', '{{h}}/people/:id/raw', '/members/:uid(\\d+)/raw']
    ])('proposes nothing for %s', (_, url, path) => {
      expect(renamed(url, path)).toBeNull();
    });

    it('renames by place, so a name used twice can become two', () => {
      expect(sameRoute('{{h}}/a/:id/b/:id', '/a/:x/b/:y')).toEqual({ method: 'GET', url: '{{h}}/a/:x/b/:y', params: [{ from: 'id', to: 'x' }, { from: 'id', to: 'y' }] });
      expect(sameRoute('{{h}}/a/:y/b/:x', '/a/:x/b/:y')?.params).toEqual([{ from: 'y', to: 'x' }, { from: 'x', to: 'y' }]);
    });

    it('leaves the part an unknown start does not cover alone, and never merges two parameters', () => {
      expect(sameRoute('{{h}}/org/:id/users/:uid', '/users/:userId', true)?.url).toBe('{{h}}/org/:id/users/:userId');
      expect(sameRoute('{{h}}/org/:userId/users/:id', '/users/:userId', true)).toBeNull();
      expect(sameRoute('{{h}}/org/:id/users/:id', '/users/:userId', true)?.url).toBe('{{h}}/org/:id/users/:userId');
      expect(renamed('{{h}}/org/:id/people/:pid/posts', '/members/:id/posts', true)).toBeNull();
    });
  });

  it('takes the wildcard of a route read from the code as the rest of the path', () => {
    expect(findDrift([route('GET', '/files/:wildcard')], [request('file', 'GET', '{{h}}/files/:path')])).toEqual([]);
  });

  it('does not take a parameter or a variable of the request for a fixed word of a route under another method', () => {
    const routes = [route('GET', '/users'), route('POST', '/users/login')];
    expect(summary(findDrift(routes, [request('list', 'GET', '{{h}}/users'), request('one', 'GET', '{{h}}/users/:id')]))).toEqual([
      ['missing-route', 'one', null],
      ['new-route', null, 'POST /users/login']
    ]);
    expect(summary(findDrift(routes, [request('gone', 'DELETE', 'http://localhost:3000/users/{{id}}')]))).toContainEqual(['missing-route', 'gone', null]);
  });

  it('proposes nothing when a plain word would become the value of a parameter', () => {
    const word = fixFor([route('GET', '/users/:id')], [request('search', 'POST', 'http://localhost:3000/users/search')], 'search');
    expect(word).toEqual({ kind: 'method-changed', fix: null });
    const ref = (url: string) => ({ uid: 'u', name: 'n', folders: [], method: 'GET', url });
    expect(proposeDriftFix({ kind: 'route-renamed', request: ref('{{h}}/orders/export/csv'), route: route('GET', '/orders/:id/items') })).toBeNull();
    expect(proposeDriftFix({ kind: 'route-renamed', request: ref('{{h}}/orders/acme/v2'), route: route('GET', '/orders/:id') })).not.toEqual(expect.objectContaining({ url: '{{h}}/orders/acme' }));
  });
});

describe('a start that every request adds to the routes of the code', () => {
  const operation = { 'x-routejay-source': 'src/routes.js:1' };
  const generated = (paths: Record<string, string[]>) => ({
    'openapi': '3.0.0',
    'x-routejay-generated': true,
    'paths': Object.fromEntries(Object.entries(paths).map(([path, methods]) => [path, Object.fromEntries(methods.map((method) => [method, operation]))]))
  });
  const requests = (...lines: string[]) => lines.map((line, index) => {
    const [method, url] = line.split(' ');
    return { uid: `r${index}`, name: line, type: 'http-request', request: { method, url } };
  });
  const spec = generated({ '/users': ['get', 'post'], '/users/{id}': ['get'], '/tags': ['get'] });

  it('is taken as set outside the code, and what is left is compared with it', () => {
    const items = requests('GET {{host}}/api/users', 'POST {{host}}/api/users', 'GET {{host}}/api/users/:id', 'GET {{host}}/api/gone/away/now');

    const { findings, outsideStart } = compareWithDescription(spec, items);

    expect(outsideStart).toBe('/api');
    expect(findings.map(({ kind, request, route }) => [kind, request?.name ?? route?.path])).toEqual([
      ['missing-route', 'GET {{host}}/api/gone/away/now'],
      ['new-route', '/api/tags']
    ]);
  });

  it('keeps it in the fix of a renamed parameter', () => {
    const items = requests('GET {{host}}/api/users', 'POST {{host}}/api/users', 'GET {{host}}/api/users/:userId', 'GET {{host}}/api/tags');

    const [finding] = findDescriptionDrift(spec, items);

    expect(proposeDriftFix(finding)?.url).toBe('{{host}}/api/users/:id');
  });

  it.each([
    ['some requests fit the routes as they are', spec, ['GET {{host}}/users', 'POST {{host}}/api/users', 'GET {{host}}/api/users/:id', 'GET {{host}}/api/tags']],
    ['too few requests share it', spec, ['GET {{host}}/api/users', 'GET {{host}}/api/tags']],
    ['a description says where its routes start', { ...spec, 'x-routejay-generated': undefined }, ['GET {{host}}/api/users', 'POST {{host}}/api/users', 'GET {{host}}/api/tags']]
  ])('is not assumed when %s', (_, description, lines) => {
    const { findings, outsideStart } = compareWithDescription(description, requests(...lines));

    expect(outsideStart).toBe('');
    expect(findings.length).toBeGreaterThan(0);
  });

  it('takes a request to PUT or to PATCH as a call to both when they reach the same code', () => {
    const update = [{ method: 'PATCH', path: '/users/:id' }, { method: 'PUT', path: '/users/:id', sameAs: 'PATCH' }];
    const calling = (method: string) => [{ uid: 'a', type: 'http-request', name: 'Update', request: { method, url: '{{host}}/users/1' } }];

    expect(findDrift(update, calling('PUT'))).toEqual([]);
    expect(findDrift(update, calling('PATCH'))).toEqual([]);
    expect(findDrift(update, calling('POST'))).toMatchObject([{ kind: 'method-changed', route: { method: 'PATCH' } }]);
    expect(findDrift(update, [])).toMatchObject([{ kind: 'new-route', route: { method: 'PATCH' } }]);
  });
});
