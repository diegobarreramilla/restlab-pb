// The app's Jest setup replaces nanoid with a stub that lacks customAlphabet, which the importer uses for ids.
jest.mock('nanoid', () => {
  let counter = 0;
  const next = () => String(counter++).padStart(21, '0');
  return { nanoid: next, customAlphabet: () => next };
});

import { buildRoutes, buildCollectionRoutes, findRoute, matchRoutes, requestChangesFor, splitTypedUrl } from './index';

const spec = {
  openapi: '3.0.0',
  info: { title: 'Pets', version: '1' },
  servers: [{ url: 'https://api.pets.test/v1' }],
  paths: {
    '/pets': {
      get: { summary: 'List pets', parameters: [{ name: 'limit', in: 'query', required: true, schema: { type: 'integer' } }, { name: 'tag', in: 'query', schema: { type: 'string' } }] },
      post: {
        summary: 'Create a pet',
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' } } } } } }
      }
    },
    '/pets/{petId}': {
      get: { summary: 'Get a pet', parameters: [{ name: 'petId', in: 'path', required: true, schema: { type: 'string' } }] },
      delete: { summary: 'Delete a pet', parameters: [{ name: 'petId', in: 'path', required: true, schema: { type: 'string' } }] }
    },
    '/pets/{petId}/toys': { get: { summary: 'List the toys of a pet' } },
    '/owners': { get: { summary: 'List owners' } }
  }
};

const routes = buildRoutes(spec, 'pets.yaml');
const labels = (list) => list.map((route) => `${route.method} ${route.path}`);

describe('buildRoutes', () => {
  it('lists every operation with its method, its path in the app syntax and its summary', () => {
    expect(labels(routes).sort()).toEqual([
      'DELETE /pets/:petId',
      'GET /owners',
      'GET /pets',
      'GET /pets/:petId',
      'GET /pets/:petId/toys',
      'POST /pets'
    ]);
    expect(routes.find((route) => route.method === 'POST').name).toBe('Create a pet');
    expect(routes[0]).toMatchObject({ baseUrl: 'https://api.pets.test/v1', source: 'pets.yaml' });
  });

  it('says where the code declares a route read from source code, and nothing for a written description', () => {
    const fromCode = buildRoutes({ 'openapi': '3.0.3', 'x-routejay-generated': true, 'paths': { '/users/{id}': { get: { 'x-routejay-source': 'src/users.js:4' } } } }, 'code');
    expect(fromCode[0]).toMatchObject({ path: '/users/:id', location: 'src/users.js:4' });
    expect(routes[0].location).toBeUndefined();
  });

  it('reads a Swagger 2 description', () => {
    const swagger = { swagger: '2.0', info: { title: 'Old', version: '1' }, host: 'old.test', basePath: '/api', schemes: ['https'], paths: { '/ping': { get: { summary: 'Ping' } } } };

    expect(labels(buildRoutes(swagger))).toEqual(['GET /ping']);
  });

  it('returns nothing for something that is not a description', () => {
    expect(buildRoutes(null)).toEqual([]);
    expect(buildRoutes('nope')).toEqual([]);
    expect(buildRoutes({ hello: 'world' })).toEqual([]);
  });
});

describe('splitTypedUrl', () => {
  it.each([
    ['https://api.test/v1/us', 'https://api.test', '/v1/us'],
    ['{{host}}/us', '{{host}}', '/us'],
    ['localhost:3000/', 'localhost:3000', '/'],
    ['/pets?limit=1', '', '/pets'],
    ['https://api.test', 'https://api.test', null],
    ['{{host}}', '{{host}}', null],
    ['', '', null]
  ])('%s', (typed, base, path) => {
    expect(splitTypedUrl(typed)).toEqual({ base, path });
  });
});

describe('matchRoutes', () => {
  it('suggests nothing until a path is started', () => {
    expect(matchRoutes(routes, 'https://api.pets.test')).toEqual([]);
    expect(matchRoutes(routes, '{{baseUrl}}')).toEqual([]);
  });

  it('suggests every route once the path starts', () => {
    expect(matchRoutes(routes, '{{baseUrl}}/')).toHaveLength(6);
  });

  it('narrows as the path is typed, whatever the case', () => {
    expect(labels(matchRoutes(routes, '{{baseUrl}}/PE', { method: 'GET' }))).toEqual([
      'GET /pets',
      'GET /pets/:petId',
      'GET /pets/:petId/toys',
      'POST /pets',
      'DELETE /pets/:petId'
    ]);
  });

  it('lets a real value stand where the route has a parameter', () => {
    expect(labels(matchRoutes(routes, 'http://localhost:3000/pets/42/', { method: 'GET' }))).toEqual(['GET /pets/:petId/toys']);
    expect(labels(matchRoutes(routes, 'http://localhost:3000/pets/42/to'))).toEqual(['GET /pets/:petId/toys']);
  });

  it('accepts the base path of the server typed before the route', () => {
    expect(labels(matchRoutes(routes, 'http://localhost:3000/v1/own'))).toEqual(['GET /owners']);
  });

  it('finds a word in the middle of a route when nothing starts with it', () => {
    expect(labels(matchRoutes(routes, '{{baseUrl}}/toys'))).toEqual(['GET /pets/:petId/toys']);
  });

  it('puts the routes of the selected method first and drops the one already written in full', () => {
    expect(labels(matchRoutes(routes, '{{baseUrl}}/pets', { method: 'POST' }))[0]).toBe('GET /pets');
    expect(labels(matchRoutes(routes, '{{baseUrl}}/pets', { method: 'POST' }))).not.toContain('POST /pets');
  });

  it('suggests nothing for a path the description does not have', () => {
    expect(matchRoutes(routes, '{{baseUrl}}/invoices/')).toEqual([]);
  });
});

describe('requestChangesFor', () => {
  const route = (label) => routes.find((candidate) => `${candidate.method} ${candidate.path}` === label);
  const empty = { body: { mode: 'none' } };

  it('keeps the server the user typed and completes the path and the method', () => {
    expect(requestChangesFor(route('DELETE /pets/:petId'), { typedUrl: '{{host}}/pe', currentRequest: empty })).toEqual({
      url: '{{host}}/pets/:petId',
      method: 'DELETE'
    });
  });

  it('uses the server of the description when none was typed', () => {
    expect(requestChangesFor(route('GET /owners'), { typedUrl: '/ow', currentRequest: empty }).url).toBe('https://api.pets.test/v1/owners');
  });

  it('keeps the base path the user typed', () => {
    expect(requestChangesFor(route('GET /owners'), { typedUrl: 'http://localhost:3000/v1/ow', currentRequest: empty }).url)
      .toBe('http://localhost:3000/v1/owners');
  });

  it('adds the required query parameters and leaves the optional ones out', () => {
    expect(requestChangesFor(route('GET /pets'), { typedUrl: '{{host}}/', currentRequest: empty }).url).toBe('{{host}}/pets?limit=');
  });

  it('offers the body of the description only to a request without one', () => {
    const withBody = requestChangesFor(route('POST /pets'), { typedUrl: '{{host}}/', currentRequest: empty });
    expect(withBody.body.mode).toBe('json');
    expect(JSON.parse(withBody.body.json)).toEqual({ name: '' });

    const keepsMine = requestChangesFor(route('POST /pets'), { typedUrl: '{{host}}/', currentRequest: { body: { mode: 'json', json: '{"mine":1}' } } });
    expect(keepsMine.body).toBeUndefined();
  });
});

describe('speed', () => {
  const bigSpec = { openapi: '3.0.0', info: { title: 'Big', version: '1' }, paths: {} };
  for (let index = 0; index < 5000; index++) {
    bigSpec.paths[`/group${index % 50}/resource${index}/{id}`] = {
      get: { summary: `Get ${index}`, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }] },
      post: { summary: `Create ${index}`, requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' } } } } } } }
    };
  }

  it('lists ten thousand routes and answers a keystroke without the user noticing', () => {
    const startedListing = performance.now();
    const bigRoutes = buildRoutes(bigSpec, 'big');
    const listing = performance.now() - startedListing;

    const startedMatching = performance.now();
    const matches = matchRoutes(bigRoutes, 'http://localhost:3000/group7/resource1', { method: 'GET' });
    const matching = performance.now() - startedMatching;

    expect(bigRoutes).toHaveLength(10000);
    expect(matches.length).toBeGreaterThan(0);
    // Wide margins, since other tests share the machine: they catch work that grows out of hand, not a slow run
    expect(listing).toBeLessThan(5000);
    expect(matching).toBeLessThan(500);
  });

  it('lists a description only once, however many times it is asked for', () => {
    expect(buildRoutes(bigSpec, 'big')).toBe(buildRoutes(bigSpec, 'big'));
  });

  it('builds the request of a route only when it is chosen', () => {
    const [route] = matchRoutes(buildRoutes(bigSpec, 'big'), '/group7/resource4957', { method: 'POST' });

    expect(route.request.body.mode).toBe('json');
  });
});

describe('routes in the middle of a path', () => {
  const nested = buildRoutes({ openapi: '3.0.0', info: { title: 'N', version: '1' }, paths: { '/api/v1/users/{id}': { get: {} }, '/api/v1/users/{id}/posts': { get: {} }, '/api/v1/teams': { get: {} } } });

  it('finds a route by a later segment, so the leading ones need not be typed', () => {
    expect(labels(matchRoutes(nested, 'http://localhost/users/'))).toEqual(['GET /api/v1/users/:id', 'GET /api/v1/users/:id/posts']);
  });

  it('prefers the routes that fit from the start', () => {
    const mixed = [...nested, ...buildRoutes({ openapi: '3.0.0', info: { title: 'M', version: '1' }, paths: { '/users': { get: {} } } })];

    expect(labels(matchRoutes(mixed, '/users'))[0]).toBe('GET /users');
  });

  it('does not take a typed value for a parameter in the middle of a route', () => {
    expect(matchRoutes(nested, '/42/posts')).toEqual([]);
  });
});

describe('buildCollectionRoutes', () => {
  const request = (uid, method, url, extra = {}) => ({ uid, type: 'http-request', name: uid, request: { method, url }, ...extra });
  const items = [
    request('list', 'GET', '{{host}}/orders?page=1'),
    { type: 'folder', items: [request('one', 'GET', 'https://shop.test/orders/:id'), request('again', 'GET', 'http://other.test/orders/:id')] },
    request('editing', 'POST', '{{host}}/orders'),
    request('home', 'GET', 'https://shop.test/'),
    request('draft', 'GET', '', { draft: { request: { method: 'PUT', url: '{{host}}/carts/:id' } } }),
    request('scratch', 'GET', '{{host}}/never-saved', { isTransient: true })
  ];

  it('offers the paths the collection already uses, once each, without the request being edited', () => {
    expect(labels(buildCollectionRoutes(items, { skipUid: 'editing' }))).toEqual(['GET /orders', 'GET /orders/:id', 'PUT /carts/:id']);
  });

  it('completes only the path and the method, keeping the typed server', () => {
    const [route] = matchRoutes(buildCollectionRoutes(items), '{{host}}/car');

    expect(requestChangesFor(route, { typedUrl: '{{host}}/car', currentRequest: {} })).toEqual({ url: '{{host}}/carts/:id', method: 'PUT' });
  });
});

describe('headers and authentication', () => {
  const secured = buildRoutes({
    openapi: '3.0.0',
    info: { title: 'S', version: '1' },
    components: { securitySchemes: { token: { type: 'http', scheme: 'bearer' } } },
    security: [{ token: [] }],
    paths: {
      '/reports': {
        get: {
          parameters: [
            { name: 'X-Tenant', in: 'header', required: true, schema: { type: 'string' } },
            { name: 'X-Trace', in: 'header', schema: { type: 'string' } }
          ]
        }
      }
    }
  });
  const [route] = secured;

  it('adds the required headers the request does not send yet and keeps the ones it has', () => {
    const mine = { name: 'Accept', value: 'text/csv', enabled: true };

    const { headers } = requestChangesFor(route, { typedUrl: '/rep', currentRequest: { headers: [mine] } });

    expect(headers.map((header) => header.name)).toEqual(['Accept', 'X-Tenant']);
    expect(headers[0]).toBe(mine);
  });

  it('leaves a header alone when the request already has it, whatever its case', () => {
    const changes = requestChangesFor(route, { typedUrl: '/rep', currentRequest: { headers: [{ name: 'x-tenant', value: 'acme', enabled: true }] } });

    expect(changes.headers).toBeUndefined();
  });

  it('sets the authentication of the description only where the request has none', () => {
    expect(requestChangesFor(route, { typedUrl: '/rep', currentRequest: {}, canSetAuth: true }).auth.mode).toBe('bearer');
    expect(requestChangesFor(route, { typedUrl: '/rep', currentRequest: {}, canSetAuth: false }).auth).toBeUndefined();
  });
});

describe('findRoute', () => {
  const label = (route) => (route ? `${route.method} ${route.path}` : null);

  it('finds the route a request written out in full calls, a value standing for a parameter', () => {
    expect(label(findRoute(routes, '{{host}}/pets/42', 'get'))).toBe('GET /pets/:petId');
    expect(label(findRoute(routes, 'https://api.pets.test/v1/pets/42/toys?x=1', 'GET'))).toBe('GET /pets/:petId/toys');
  });

  it('asks for the same method and the whole path, not the start of one', () => {
    expect(findRoute(routes, '{{host}}/pets/42', 'PATCH')).toBeNull();
    expect(findRoute(routes, '{{host}}/pe', 'GET')).toBeNull();
    expect(findRoute(routes, '{{host}}', 'GET')).toBeNull();
    expect(findRoute(routes, undefined, 'GET')).toBeNull();
  });
});
