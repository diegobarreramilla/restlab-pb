import { findCodeDrift } from 'utils/code-drift';
import { proposeRequests } from './index';

let mockNextId = 0;
jest.mock('nanoid', () => {
  const next = () => String(mockNextId++).padStart(21, 'u');
  return { nanoid: next, customAlphabet: () => next };
});

const operation = (location, extra) => ({ 'x-routejay-source': location, 'responses': {}, ...extra });
const fromCode = (paths) => ({ 'openapi': '3.0.3', 'x-routejay-generated': true, 'info': { title: 'shop', version: '1' }, paths });
const request = (method, url) => ({ uid: `${method}${url}`, name: url, type: 'http-request', request: { method, url } });

const propose = (spec, items = [], root) => {
  const project = { projectPath: '/code/shop', spec };
  return proposeRequests(project, findCodeDrift(project, items, root), { items, root });
};
const urls = ({ server, requests }) => requests.map((each) => `${each.request.method} ${server}${each.request.path}`);

describe('proposeRequests', () => {
  const users = fromCode({
    '/api/users': { get: operation('u.js:1'), post: operation('u.js:2') },
    '/api/users/{id}': { get: operation('u.js:3', { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }] }) },
    '/health': { get: operation('app.js:1') }
  });

  it('proposes a request for each route of an empty collection, in folders named after the routes', () => {
    const proposal = propose(users);
    expect(urls(proposal)).toEqual(['GET {{baseUrl}}/api/users', 'POST {{baseUrl}}/api/users', 'GET {{baseUrl}}/api/users/:id', 'GET {{baseUrl}}/health']);
    expect(proposal.requests.map(({ folder }) => folder)).toEqual(['users', 'users', 'users', '']);
    expect(proposal.requests[2]).toMatchObject({ name: 'GET /api/users/:id', filename: 'GET api users id' });
    expect(proposal.requests[2].request.params.filter(({ type }) => type === 'path').map(({ name }) => name)).toEqual(['id']);
    expect(proposal.requests[2].request.auth).toEqual({ mode: 'inherit' });
  });

  it('uses the server of the saved requests and leaves out the routes they already call', () => {
    expect(urls(propose(users, [request('GET', 'http://localhost:3000/api/users'), request('GET', 'https://other.test/x')]))).toEqual([
      'POST http://localhost:3000/api/users',
      'GET http://localhost:3000/api/users/:id',
      'GET http://localhost:3000/health'
    ]);
  });

  it('does not repeat the start of the routes that the variable of the server already holds', () => {
    expect(urls(propose(users, [request('GET', '{{host}}/users')]))).toEqual(['POST {{host}}/users', 'GET {{host}}/users/:id', 'GET {{host}}/health']);
  });

  it('adds the start that the saved requests add to every route in the code', () => {
    const spec = fromCode({ '/users': { get: operation('u.js:1'), post: operation('u.js:2') }, '/orders': { get: operation('o.js:1') }, '/orders/{id}': { get: operation('o.js:2') }, '/items': { get: operation('i.js:1'), post: operation('i.js:2') } });
    const items = [request('GET', 'http://localhost/api/users'), request('GET', 'http://localhost/api/orders'), request('GET', 'http://localhost/api/orders/:id'), request('GET', 'http://localhost/api/items')];
    expect(urls(propose(spec, items))).toEqual(['POST http://localhost/api/users', 'POST http://localhost/api/items']);
  });

  it('takes the start of a router it could not place from a request that calls it, and says when there is none', () => {
    const spec = fromCode({ '/list': { get: operation('r.js:1', { 'x-routejay-incomplete': true }) }, '/save': { post: operation('r.js:2', { 'x-routejay-incomplete': true }) } });
    expect(propose(spec).requests.map(({ isPathUnsure }) => isPathUnsure)).toEqual([true, true]);
    const known = propose(spec, [request('GET', '{{host}}/v2/things/list')]);
    expect(urls(known)).toEqual(['POST {{host}}/v2/things/save']);
    expect(known.requests[0].isPathUnsure).toBe(false);
  });

  it('puts the requests in a folder that exists, whatever its case, even a single one', () => {
    const folder = { uid: 'f', type: 'folder', name: 'Health', items: [] };
    expect(propose(users, [folder]).requests.map(({ folder: name }) => name)).toEqual(['users', 'users', 'users', 'Health']);
  });

  it('fills the request with what a description says: name, tag, required query, body and authentication', () => {
    const spec = {
      openapi: '3.0.0',
      info: { title: 'shop', version: '1' },
      servers: [{ url: 'https://api.shop.test/v1' }],
      components: { securitySchemes: { token: { type: 'http', scheme: 'bearer' } } },
      security: [{ token: [] }],
      paths: {
        '/orders': {
          get: { tags: ['Orders'], summary: 'List orders', parameters: [{ name: 'page', in: 'query', required: true, schema: { type: 'integer' } }], responses: {} },
          post: { tags: ['Orders'], summary: 'Create an order', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { sku: { type: 'string' } } } } } }, responses: {} }
        }
      }
    };
    const { server, requests: [list, create] } = propose(spec);
    expect(server).toBe('https://api.shop.test');
    expect(list).toMatchObject({ name: 'List orders', folder: 'Orders', request: { auth: { mode: 'bearer' } } });
    expect(list.request.path).toMatch(/^\/v1\/orders\?page=/);
    expect(create.request.body.mode).toBe('json');
    expect(create.request.body.json).toContain('sku');
    expect(propose(spec, [], { request: { auth: { mode: 'bearer' } } }).requests[0].request.auth).toEqual({ mode: 'inherit' });
  });

  it('proposes nothing when every route has its request', () => {
    expect(propose(fromCode({ '/health': { get: operation('a.js:1') } }), [request('GET', '{{host}}/health')]).requests).toEqual([]);
  });

  it('stays quick with a project of hundreds of routes', () => {
    const spec = fromCode(Object.fromEntries(Array.from({ length: 1000 }, (_, index) => [`/r${index}/{id}`, { get: operation(`r.js:${index}`) }])));
    const start = Date.now();
    expect(propose(spec, Array.from({ length: 200 }, (_, index) => request('GET', `{{host}}/r${index}/1`))).requests).toHaveLength(800);
    expect(Date.now() - start).toBeLessThan(5000);
  });
});
