jest.mock('nanoid', () => ({ nanoid: () => 'n'.repeat(21), customAlphabet: () => () => 'u'.repeat(21) }));

import { buildProbeParams, buildSecurityProbeRequest, changesData, otherEnvironments, probeVerdict } from './index';

const env = (uid, variables) => ({
  uid,
  name: uid === 'a' ? 'User A' : 'User B',
  variables: Object.entries(variables).map(([name, value]) => ({ uid: `${uid}-${name}`, name, value: typeof value === 'object' ? value.value : value, secret: typeof value === 'object' && value.secret, enabled: true }))
});

const item = {
  uid: 'item-1',
  type: 'http-request',
  name: 'Get user',
  request: {
    method: 'GET',
    url: '{{host}}/users/{{userId}}',
    params: [{ name: 'expand', value: '{{expand}}', type: 'query', enabled: true }],
    headers: [{ name: 'Authorization', value: 'Bearer {{token}}', enabled: true }, { name: 'X-Tenant', value: '{{tenant}}', enabled: true }],
    body: { mode: 'none' },
    auth: { mode: 'inherit' },
    assertions: [{ uid: 'as1', name: 'res.status', value: 'eq 200', enabled: true }]
  },
  settings: { encodeUrl: true }
};

const collection = (overrides = {}) => ({
  uid: 'col-1',
  pathname: '/c',
  activeEnvironmentUid: 'a',
  environments: [
    env('a', { host: 'http://localhost:3000', userId: '42', token: { value: 'secret-a', secret: true }, tenant: 'acme', expand: 'all' }),
    env('b', { host: 'http://localhost:3000', userId: '7', token: 'token-b', tenant: 'other' })
  ],
  root: { request: { headers: [] } },
  runtimeVariables: { token: 'from-login' },
  items: [item],
  ...overrides
});

describe('security probes in the app', () => {
  it('reads an answer as a finding only when it carries data', () => {
    expect(probeVerdict({ status: 200, size: 12 })).toBe('finding');
    expect(probeVerdict({ status: 204, size: 0 })).toBe('other');
    expect(probeVerdict({ status: 401, size: 30 })).toBe('refused');
    expect(probeVerdict({ status: 403, size: 0 })).toBe('refused');
    expect(probeVerdict({ status: 404, size: 9 })).toBe('other');
    expect(probeVerdict({ error: 'host-not-declared' })).toBe('error');
    expect(probeVerdict(null)).toBe('error');
  });

  it('offers every environment but the active one, and knows which methods change data', () => {
    expect(otherEnvironments(collection()).map((environment) => environment.uid)).toEqual(['b']);
    expect(changesData(item)).toBe(false);
    expect(changesData({ ...item, draft: { request: { ...item.request, method: 'delete' } } })).toBe(true);
  });

  it('builds the probe from copies, with the active and the other environment resolved', () => {
    const source = collection();
    const params = buildProbeParams({ item, collection: source, globalEnvironments: { globalEnvironments: [], activeGlobalEnvironmentUid: null }, mode: 'other-environment', otherEnvironmentUid: 'b', allowDataChange: false });
    expect(params.environment.uid).toBe('a');
    expect(params.otherEnvironment.uid).toBe('b');
    expect(params.runtimeVariables).toEqual({ token: 'from-login' });
    expect(params.collection).not.toBe(source);
    expect(buildProbeParams({ item, collection: source, globalEnvironments: {}, mode: 'no-auth' }).otherEnvironment).toBeUndefined();
  });

  it('saves a no-auth probe with auth none, without credential headers and with a refusal assertion', () => {
    const saved = buildSecurityProbeRequest({ item, collection: collection(), mode: 'no-auth' });
    expect(saved.name).toBe('Get user (without credentials)');
    expect(saved.request.auth).toEqual({ mode: 'none' });
    expect(saved.request.headers.map((header) => header.name)).toEqual(['X-Tenant']);
    expect(saved.request.assertions.map(({ name, value }) => [name, value])).toEqual([['res.status', 'eq 200'], ['res.status', 'in 401, 403']]);
    expect(saved.request.docs).toContain('without credentials');
    expect(item.request.auth).toEqual({ mode: 'inherit' });
  });

  it('refuses to save a no-auth probe the collection would add a credential header to', () => {
    const withHeader = collection({ root: { request: { headers: [{ name: 'X-Api-Key', value: '{{key}}', enabled: true }] } } });
    expect(buildSecurityProbeRequest({ item, collection: withHeader, mode: 'no-auth' })).toEqual({ error: 'inherited-credential-headers' });
  });

  it('keeps each kind of protected value a variable on its own: a credential, a secret, and anything in a credential header', () => {
    const source = collection();
    source.environments[0] = env('a', { host: 'http://localhost:3000', userId: '42', token: 'plain-token-a', tenant: { value: 'secret-tenant', secret: true }, expand: 'all' });
    const withScheme = { ...item, request: { ...item.request, params: [...item.request.params, { name: 'access_token', value: '{{token}}', type: 'query', enabled: true }], headers: [{ name: 'Authorization', value: 'Bearer {{token}} {{expand}}', enabled: true }, item.request.headers[1]] } };
    const saved = buildSecurityProbeRequest({ item: withScheme, collection: source, mode: 'other-environment', otherEnvironmentUid: 'b', credentialNames: ['token'] });
    expect(saved.request.headers).toEqual([{ name: 'Authorization', value: 'Bearer {{token}} {{expand}}', enabled: true }, { name: 'X-Tenant', value: '{{tenant}}', enabled: true }]);
    expect(saved.request.params.map((param) => param.value)).toEqual(['all', '{{token}}']);
    expect(JSON.stringify(saved)).not.toMatch(/plain-token-a|secret-tenant/);
  });

  it('saves an other-environment probe with the active ids written in and credentials and secrets kept as variables', () => {
    const saved = buildSecurityProbeRequest({ item, collection: collection(), mode: 'other-environment', otherEnvironmentUid: 'b', credentialNames: ['token'] });
    expect(saved.name).toBe('Get user (as User B)');
    expect(saved.request.url).toBe('http://localhost:3000/users/42');
    expect(saved.request.params[0].value).toBe('all');
    expect(saved.request.headers).toEqual([{ name: 'Authorization', value: 'Bearer {{token}}', enabled: true }, { name: 'X-Tenant', value: 'acme', enabled: true }]);
    expect(saved.request.auth).toEqual({ mode: 'inherit' });
    expect(saved.request.docs).toContain('"User B"');
    expect(JSON.stringify(saved)).not.toContain('secret-a');
  });

  describe('what a request takes from its folders', () => {
    const nested = (folderRequest) => {
      const inner = { ...item, uid: 'nested-1', request: { ...item.request, headers: [{ name: 'X-Tenant', value: 'own', enabled: true }], vars: { req: [{ name: 'scope', value: 'request', enabled: true }] } } };
      const folder = { uid: 'folder-1', type: 'folder', name: 'admin', root: { request: folderRequest }, items: [inner] };
      return { inner, source: collection({ items: [folder] }) };
    };

    it('takes the folder\'s auth, headers and variables into an other-environment copy, the request\'s own winning', () => {
      const { inner, source } = nested({
        auth: { mode: 'bearer', bearer: { token: '{{token}}' } },
        headers: [{ name: 'x-tenant', value: 'folder', enabled: true }, { name: 'X-Region', value: '{{expand}}', enabled: true }, { name: 'X-Off', value: 'no', enabled: false }],
        vars: { req: [{ name: 'scope', value: 'folder', enabled: true }, { name: 'page', value: '{{userId}}', enabled: true }] }
      });
      const saved = buildSecurityProbeRequest({ item: inner, collection: source, mode: 'other-environment', otherEnvironmentUid: 'b', credentialNames: ['token'] });
      expect(saved.request.auth).toEqual({ mode: 'bearer', bearer: { token: '{{token}}' } });
      expect(saved.request.headers.map(({ name, value }) => [name, value])).toEqual([['X-Region', 'all'], ['X-Tenant', 'own']]);
      expect(saved.request.vars.req.map(({ name, value }) => [name, value])).toEqual([['page', '42'], ['scope', 'request']]);
    });

    it('keeps no credential header of a folder in a no-auth copy', () => {
      const { inner, source } = nested({ headers: [{ name: 'X-Api-Key', value: '{{token}}', enabled: true }, { name: 'X-Region', value: 'eu', enabled: true }] });
      const saved = buildSecurityProbeRequest({ item: inner, collection: source, mode: 'no-auth' });
      expect(saved.request.auth).toEqual({ mode: 'none' });
      expect(saved.request.headers.map((header) => header.name)).toEqual(['X-Region', 'X-Tenant']);
    });
  });

  it('expects the refusal instead of the original status, keeping the other assertions', () => {
    const withAssertions = { ...item, request: { ...item.request, assertions: [{ uid: 'a', name: 'res.status', value: 'eq 200', enabled: true }, { uid: 'b', name: 'res.body.id', value: 'isDefined', enabled: true }] } };
    const saved = buildSecurityProbeRequest({ item: withAssertions, collection: collection(), mode: 'no-auth' });
    expect(saved.request.assertions.map(({ name, value, enabled }) => [name, value, enabled])).toEqual([
      ['res.status', 'eq 200', false],
      ['res.body.id', 'isDefined', true],
      ['res.status', 'in 401, 403', true]
    ]);
  });

  it('writes in nested values whole, and keeps as variables the values named like a credential', () => {
    const source = collection();
    source.environments[0] = env('a', { host: 'http://localhost:3000', base: '{{host}}/v1', userId: '42', sessionToken: 'plain-session', token: 'a', tenant: 'acme', expand: 'all' });
    const withNested = { ...item, request: { ...item.request, url: '{{base}}/users/{{userId}}', headers: [{ name: 'X-Trace', value: '{{sessionToken}}', enabled: true }] } };
    const saved = buildSecurityProbeRequest({ item: withNested, collection: source, mode: 'other-environment', otherEnvironmentUid: 'b', credentialNames: ['token'] });
    expect(saved.request.url).toBe('http://localhost:3000/v1/users/42');
    expect(saved.request.headers[0].value).toBe('{{sessionToken}}');
  });

  it('takes the credentials a URL can carry out of a no-auth copy', () => {
    const withUrlCredentials = { ...item, request: { ...item.request, url: 'http://ann:pw@{{host}}/users/{{userId}}?api_key={{key}}&expand={{expand}}', params: [{ name: 'api_key', value: '{{key}}', type: 'query', enabled: true }, { name: 'expand', value: '{{expand}}', type: 'query', enabled: true }] } };
    const saved = buildSecurityProbeRequest({ item: withUrlCredentials, collection: collection(), mode: 'no-auth' });
    expect(saved.request.url).toBe('http://{{host}}/users/{{userId}}?expand={{expand}}');
    expect(saved.request.params.map((param) => param.name)).toEqual(['expand']);
  });

  it('refuses a copy the Security folder would change: its credential header for no-auth, its own auth for another environment', () => {
    const securityFolder = (request) => ({ uid: 'sec', type: 'folder', name: 'Security', root: { request }, items: [] });
    expect(buildSecurityProbeRequest({ item, collection: collection({ items: [item, securityFolder({ headers: [{ name: 'Cookie', value: 'x', enabled: true }] })] }), mode: 'no-auth' }))
      .toEqual({ error: 'inherited-credential-headers' });
    expect(buildSecurityProbeRequest({ item, collection: collection({ items: [item, securityFolder({ auth: { mode: 'basic' } })] }), mode: 'other-environment', otherEnvironmentUid: 'b', credentialNames: ['token'] }))
      .toEqual({ error: 'security-folder-auth' });
    expect(buildSecurityProbeRequest({ item, collection: collection({ items: [item, securityFolder({ auth: { mode: 'inherit' } })] }), mode: 'other-environment', otherEnvironmentUid: 'b', credentialNames: ['token'] }).error)
      .toBeUndefined();
  });

  it('keeps the saved name short enough for a file name', () => {
    const long = { ...item, name: 'x'.repeat(300) };
    expect(buildSecurityProbeRequest({ item: long, collection: collection(), mode: 'no-auth' }).name).toBe(`${'x'.repeat(150)} (without credentials)`);
  });
});
