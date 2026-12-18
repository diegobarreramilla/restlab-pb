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
});
