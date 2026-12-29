import { routesToOpenApi } from './to-openapi';
import { listCodeRoutes, withServedDescription } from './served';

const route = (method, path, extra) => ({ method, path, file: 'app.js', line: 1, ...extra });
const code = (...routes) => routesToOpenApi(routes, { title: 'shop' });
const project = (spec) => ({ projectPath: '/code/shop', frameworks: [], truncated: false, source: spec ? 'code' : 'none', spec, routeCount: 0, incompleteCount: 0 });
const list = (spec) => Object.entries(spec.paths).flatMap(([path, item]) => Object.keys(item).filter((key) => key !== 'parameters').map((method) => `${method} ${path}`)).sort();
const openapi = (paths, extra) => ({ openapi: '3.1.0', info: { title: 'Shop', version: '2' }, components: { schemas: { User: { type: 'object' } } }, paths, ...extra });
const body = { requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/User' } } } }, responses: {} };

const merge = ({ now, then = now, spec, url = 'http://localhost:8000/openapi.json' }) =>
  withServedDescription(project(now), { url, readAt: 5, spec, codeRoutes: listCodeRoutes(then) });

describe('withServedDescription', () => {
  it('takes what each route sends from the server and where it is written from the code', () => {
    const result = merge({ now: code(route('post', '/users'), route('get', '/users/{id}')), spec: openapi({ '/users': { post: body }, '/users/{user_id}': { parameters: [{ name: 'user_id', in: 'path' }], get: { responses: {} } } }) });
    expect(result).toMatchObject({ source: 'server', specUrl: 'http://localhost:8000/openapi.json', readAt: 5, routeCount: 2, incompleteCount: 0 });
    expect(list(result.spec)).toEqual(['get /users/{user_id}', 'post /users']);
    expect(result.spec.paths['/users'].post).toMatchObject({ ...body, 'x-routejay-source': 'app.js:1' });
    expect(result.spec.paths['/users/{user_id}'].parameters).toHaveLength(1);
    expect(result.spec.components.schemas.User).toBeDefined();
    expect(result.spec['x-routejay-generated']).toBeUndefined();
    expect(result.spec.servers).toEqual([{ url: 'http://localhost:8000' }]);
  });

  it('follows the code after the server was read: a new route is added, a removed or renamed one goes', () => {
    const then = code(route('get', '/users'), route('get', '/users/{id}'), route('delete', '/users/{id}'));
    const now = code(route('get', '/users'), route('get', '/users/{userId}'), route('post', '/orders'));
    const { spec } = merge({ then, now, spec: openapi({ '/users': { get: {} }, '/users/{id}': { get: {}, delete: {} }, '/docs': { get: {} } }) });
    expect(list(spec)).toEqual(['get /docs', 'get /users', 'get /users/{userId}', 'post /orders']);
    expect(spec.paths['/orders'].post['x-routejay-generated']).toBe(true);
    expect(spec.paths['/users/{userId}'].get['x-routejay-generated']).toBe(true);
    expect(spec.paths['/users'].get['x-routejay-generated']).toBeUndefined();
  });

  it('writes whole paths, whether or not the code has the start its server adds', () => {
    const served = openapi({ '/users': { get: {} } }, { servers: [{ url: 'https://shop.test/v9' }, { url: 'http://localhost:8000/api/' }] });
    for (const start of ['', '/api']) {
      const then = code(route('get', `${start}/users`));
      const { spec } = merge({ then, now: code(route('get', `${start}/users`), route('get', `${start}/new`)), spec: served });
      expect(list(spec)).toEqual(['get /api/new', 'get /api/users']);
      expect(spec.paths['/api/users'].get['x-routejay-source']).toBe('app.js:1');
    }
  });

  it('understands a Swagger 2 description', () => {
    const { spec } = merge({ now: code(route('get', '/api/users')), spec: { swagger: '2.0', host: 'shop.test', basePath: '/api', schemes: ['https'], definitions: { User: {} }, paths: { '/users': { get: {} } } } });
    expect(spec).toMatchObject({ swagger: '2.0', host: 'localhost:8000', schemes: ['http'], definitions: { User: {} } });
    expect(spec.basePath).toBeUndefined();
    expect(list(spec)).toEqual(['get /api/users']);
  });

  it('finds the whole path of a route whose start the code could not tell', () => {
    const now = code(route('get', '/list', { incomplete: true }), route('get', '/lost', { incomplete: true }));
    const result = merge({ now, spec: openapi({ '/v2/things/list': { get: {} } }) });
    expect(list(result.spec)).toEqual(['get /lost', 'get /v2/things/list']);
    expect(result.incompleteCount).toBe(1);
  });

  it('works for a project whose code gives no route', () => {
    const result = merge({ now: null, spec: openapi({ '/users': { get: {} } }) });
    expect(result).toMatchObject({ source: 'server', routeCount: 1 });
  });

  it('leaves a project with a description in its folder, or never read from a server, as it is', () => {
    const file = { ...project(openapi({ '/a': { get: {} } })), source: 'file' };
    expect(withServedDescription(file, { url: 'http://localhost/openapi.json', readAt: 1, spec: openapi({}), codeRoutes: [] })).toBe(file);
    const fromCode = project(code(route('get', '/a')));
    expect(withServedDescription(fromCode, null)).toBe(fromCode);
  });
});
