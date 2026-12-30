import { describe, it, expect } from '@jest/globals';
import openApiToRoutejay, { openApiToRoutejayWithReport } from '../../../src/openapi/openapi-to-routejay';

const ok = { responses: { 200: { description: 'OK' } } };
const spec = (overrides) => ({ openapi: '3.0.3', info: { title: 'Shop', version: '1' }, paths: { '/items': { get: ok } }, ...overrides });
const requestsOf = (collection) => {
  const out = [];
  const walk = (items) => items.forEach((item) => (item.type === 'folder' ? walk(item.items) : out.push(item)));
  walk(collection.items);
  return out;
};
const environmentValues = (collection) => collection.environments.map((environment) => Object.fromEntries(environment.variables.map((variable) => [variable.name, variable.value])));

describe('relative servers', () => {
  it('resolve against the URL the description was read from, keeping server variables', () => {
    const { collection, issues } = openApiToRoutejayWithReport(
      spec({ servers: [{ url: '/api/{version}', variables: { version: { default: 'v3' } } }] }),
      { sourceUrl: 'https://shop.example.com/docs/openapi.json' }
    );
    expect(environmentValues(collection)).toEqual([{ baseUrl: 'https://shop.example.com/api/{{version}}', version: 'v3' }]);
    expect(issues).toEqual([]);
  });

  it('resolve a path without a leading slash against the folder of the description', () => {
    const collection = openApiToRoutejay(spec({ servers: [{ url: 'v2' }] }), { sourceUrl: 'https://shop.example.com/docs/openapi.json' });
    expect(environmentValues(collection)).toEqual([{ baseUrl: 'https://shop.example.com/docs/v2' }]);
  });

  it('never copy the credentials, query or fragment of the source URL into the environment', () => {
    const collection = openApiToRoutejay(spec({ servers: [{ url: '/api/v3' }, { url: '' }] }), { sourceUrl: 'https://user:token@shop.example.com/docs/openapi.json?api_key=secret#top' });
    expect(environmentValues(collection).map((values) => values.baseUrl)).toEqual(['https://shop.example.com/api/v3', 'https://shop.example.com/docs/openapi.json']);
  });

  it('stay as written, with a warning, when the description came from a file', () => {
    const { collection, issues } = openApiToRoutejayWithReport(spec({ servers: [{ url: '/api/v3' }] }));
    expect(environmentValues(collection)).toEqual([{ baseUrl: '/api/v3' }]);
    expect(issues).toEqual([expect.objectContaining({ path: 'Servers', severity: 'warning', message: expect.stringContaining('"/api/v3" is relative') })]);
  });

  it('leave absolute and templated hosts alone', () => {
    const collection = openApiToRoutejay(
      spec({ servers: [{ url: 'https://api.example.com/v1' }, { url: '{scheme}://api.example.com', variables: { scheme: { default: 'https' } } }] }),
      { sourceUrl: 'https://docs.example.com/openapi.json' }
    );
    expect(environmentValues(collection).map((values) => values.baseUrl)).toEqual(['https://api.example.com/v1', '{{scheme}}://api.example.com']);
  });
});

describe('servers of a single operation', () => {
  const server = (hostDefault) => ({ url: '{protocol}://{hostname}', variables: { hostname: { default: hostDefault }, protocol: { default: 'http' } } });
  const withOperationServer = (hostDefault) => spec({
    servers: [{ url: '{protocol}://{hostname}/api/v3', variables: { hostname: { default: 'HOSTNAME' }, protocol: { default: 'http' } } }],
    paths: { '/items': { get: ok }, '/manage/ssh': { servers: [server(hostDefault)], get: ok } }
  });

  it('leave to the environment the variables it already holds with the same value', () => {
    const manage = requestsOf(openApiToRoutejay(withOperationServer('HOSTNAME'))).find((request) => request.request.url.includes('/manage/ssh'));
    expect(manage.request.vars.req.map((variable) => `${variable.name}=${variable.value}`)).toEqual(['baseUrl={{protocol}}://{{hostname}}']);
  });

  it('keep a variable whose default differs from the environment, since the author chose it', () => {
    const manage = requestsOf(openApiToRoutejay(withOperationServer('admin.example.com'))).find((request) => request.request.url.includes('/manage/ssh'));
    expect(manage.request.vars.req.map((variable) => `${variable.name}=${variable.value}`)).toEqual(['baseUrl={{protocol}}://{{hostname}}', 'hostname=admin.example.com']);
  });
});

describe('cookies', () => {
  it('send cookie parameters together in one Cookie header with the ones that are on', () => {
    const collection = openApiToRoutejay(spec({
      paths: {
        '/items': {
          get: {
            ...ok,
            parameters: [
              { name: 'session', in: 'cookie', required: true, schema: { type: 'string', example: 'abc' } },
              { name: 'theme', in: 'cookie', schema: { type: 'string' } },
              { name: 'csrf', in: 'cookie', required: true, schema: { type: 'string', example: 'x1' } }
            ]
          }
        }
      }
    }));
    const [request] = requestsOf(collection);
    expect(request.request.headers).toEqual([expect.objectContaining({ name: 'Cookie', value: 'session=abc; csrf=x1', enabled: true, description: 'Cookie parameters: session, theme, csrf' })]);
  });

  it('send an API key the spec puts in a cookie as that cookie, for the request and the collection', () => {
    const cookieKeySpec = spec({
      components: { securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'SESSIONID' } } },
      paths: { '/items': { get: { ...ok, security: [{ session: [] }] } } }
    });
    const [request] = requestsOf(openApiToRoutejay(cookieKeySpec));
    expect(request.request.auth.apikey).toEqual({ key: 'Cookie', value: 'SESSIONID={{apiKey}}', placement: 'header' });
    expect(request.request.headers).toEqual([]);

    const collectionAuth = openApiToRoutejay({ ...cookieKeySpec, security: [{ session: [] }] }, { authPlacement: 'collection' }).root.request.auth;
    expect(collectionAuth.apikey).toEqual({ key: 'Cookie', value: 'SESSIONID={{apiKey}}', placement: 'header' });
  });
});

describe('cookies and a cookie API key together', () => {
  const both = spec({
    components: { securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: 'SESSIONID' } } },
    paths: { '/items': { get: { ...ok, security: [{ session: [] }], parameters: [{ name: 'theme', in: 'cookie', required: true, schema: { type: 'string', example: 'dark' } }] } } }
  });

  it('put the key in the same Cookie header as the parameters, so neither replaces the other', () => {
    const [request] = requestsOf(openApiToRoutejay(both));
    expect(request.request.headers).toEqual([expect.objectContaining({ name: 'Cookie', value: 'theme=dark; SESSIONID={{apiKey}}', enabled: true })]);
    expect(request.request.auth.mode).toBe('none');
  });

  it('warn when the key sits on the collection, where it would replace the request\'s Cookie header', () => {
    const { issues } = openApiToRoutejayWithReport({ ...both, security: [{ session: [] }] }, { authPlacement: 'collection' });
    expect(issues).toEqual([expect.objectContaining({ path: 'Authentication', message: expect.stringContaining('replaces their Cookie header') })]);
  });
});

describe('import report', () => {
  const reportSpec = spec({
    components: {
      securitySchemes: {
        token: { type: 'http', scheme: 'bearer' },
        oauth: { type: 'oauth2', flows: { clientCredentials: { tokenUrl: 'https://auth.example.com/token', scopes: {} } } },
        oidc: { type: 'openIdConnect', openIdConnectUrl: 'https://auth.example.com/.well-known/openid-configuration' }
      }
    },
    security: [{ token: [] }, { oauth: [] }],
    paths: {
      '/items': {
        get: ok,
        post: {
          ...ok,
          requestBody: { content: { 'application/json': { schema: { type: 'object' } }, 'application/xml': { schema: { type: 'object' } } } },
          callbacks: { created: { '{$request.body#/callback}': { post: ok } } }
        }
      },
      '/admin': { servers: [{ url: 'https://a.example.com' }, { url: 'https://b.example.com' }], get: { ...ok, security: [{ oidc: [] }] } }
    },
    webhooks: { itemSold: { post: ok } }
  });
  const { collection, issues, totalItems, importedItems, importedBreakdown } = openApiToRoutejayWithReport(reportSpec);
  const messages = issues.map((issue) => `${issue.path}: ${issue.message}`);

  it('counts the operations of the description against the requests made', () => {
    expect({ totalItems, importedItems }).toEqual({ totalItems: 3, importedItems: 3 });
    expect(importedBreakdown.requests).toBe(requestsOf(collection).length);
  });

  it('says which body type was kept when several are offered', () => {
    expect(messages).toContain('POST /items: Body accepted as application/json, application/xml; imported as application/json');
  });

  it('says which server was used when an operation lists several', () => {
    expect(messages).toContain('GET /admin: Has 2 servers; imported with the first one, https://a.example.com');
  });

  it('groups the operations that accept several ways to authenticate', () => {
    expect(messages).toContain('Authentication: 2 operations accept token or oauth; imported with token');
  });

  it('names a security scheme Routejay cannot represent', () => {
    expect(messages).toContain('Authentication: Security scheme "oidc" (openIdConnect) has no equivalent; set the auth of the 1 request that use it by hand');
  });

  it('says that callbacks and webhooks are not imported', () => {
    expect(messages.some((message) => message.startsWith('Callbacks:') && message.includes('1 operation'))).toBe(true);
    expect(messages.some((message) => message.startsWith('Webhooks:') && message.includes('itemSold'))).toBe(true);
  });

  it('marks every issue as a warning, since everything else was imported', () => {
    expect(issues.every((issue) => issue.severity === 'warning')).toBe(true);
  });

  it('returns the same collection as openApiToRoutejay', () => {
    const plain = openApiToRoutejay(reportSpec);
    expect(requestsOf(plain).map((request) => `${request.request.method} ${request.request.url}`)).toEqual(requestsOf(collection).map((request) => `${request.request.method} ${request.request.url}`));
  });

  it('does not ask to set auth by hand when the unsupported scheme is only an alternative', () => {
    const { issues: alternativeIssues } = openApiToRoutejayWithReport(spec({
      components: { securitySchemes: { token: { type: 'http', scheme: 'bearer' }, mtls: { type: 'mutualTLS' } } },
      paths: { '/items': { get: { ...ok, security: [{ token: [] }, { mtls: [] }] } } }
    }));
    expect(alternativeIssues.map((issue) => issue.message)).toEqual(['1 operation accepts token or mtls; imported with token']);
  });

  it('reports nothing for a description it imports in full', () => {
    expect(openApiToRoutejayWithReport(spec({ servers: [{ url: 'https://api.example.com' }] })).issues).toEqual([]);
  });
});
