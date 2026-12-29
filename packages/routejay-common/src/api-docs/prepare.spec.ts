import { describe, expect, it } from '@jest/globals';
import { prepareForSharing, variableNameFor } from './prepare';

const TOKEN = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789';
const request = (http: object, rest: object = {}) => ({ info: { name: 'r', type: 'http' }, http: { method: 'POST', url: 'https://x.test', ...http }, ...rest });
const prepare = (item: object, options = {}) => {
  const { openCollection, hiddenSecrets } = prepareForSharing({ info: { name: 'C' }, items: [item] }, options);
  return { item: openCollection.items[0], hiddenSecrets };
};

describe('prepareForSharing', () => {
  it('turns credentials written by hand into variables, and counts them', () => {
    const { item, hiddenSecrets } = prepare(request({
      auth: { type: 'bearer', token: 'my-real-token' },
      headers: [{ name: 'X-Api-Key', value: '9f8e7d6c' }, { name: 'Authorization', value: 'Bearer abc123xyz' }, { name: 'Accept', value: 'text/plain' }],
      params: [{ name: 'api_key', value: 'zzz999', type: 'query' }],
      url: 'https://x.test/a?api_key=zzz999&page=2'
    }));
    expect(item.http.auth.token).toBe('{{token}}');
    expect(item.http.headers.map((header: any) => header.value)).toEqual(['{{x_api_key}}', 'Bearer {{token}}', 'text/plain']);
    expect(item.http.params[0].value).toBe('{{api_key}}');
    expect(item.http.url).toBe('https://x.test/a?api_key={{api_key}}&page=2');
    expect(hiddenSecrets).toBe(5);
  });

  it('leaves alone what is already a variable', () => {
    const { item, hiddenSecrets } = prepare(request({ auth: { type: 'basic', username: 'ana', password: '{{pass}}' } }));
    expect(item.http.auth).toEqual({ type: 'basic', username: 'ana', password: '{{pass}}' });
    expect(hiddenSecrets).toBe(0);
  });

  it('reaches nested OAuth and API key values', () => {
    const { item } = prepare(request({ auth: { type: 'oauth2', credentials: { clientId: 'web', clientSecret: 'cs-12345' } } }));
    expect(item.http.auth.credentials).toEqual({ clientId: 'web', clientSecret: '{{client_secret}}' });
    expect(prepare(request({ auth: { type: 'apikey', key: 'X-Key', value: 'abc12345' } })).item.http.auth.value).toBe('{{api_key}}');
  });

  it('reads JSON bodies and saved answers, keeping the rest of the text as it was', () => {
    const { item } = prepare(request(
      { body: { type: 'json', data: '{"user": "ana", "password": "MyReal123", "id": {{id}}}' } },
      { examples: [{ name: 'ok', response: { status: 200, headers: [{ name: 'Set-Cookie', value: 'sid=abcdef' }], body: { type: 'json', data: `{"access_token": "abcdef123", "note": "${TOKEN}"}` } } }] }
    ));
    expect(item.http.body.data).toBe('{"user": "ana", "password": "{{password}}", "id": {{id}}}');
    expect(item.examples[0].response.body.data).toBe('{"access_token": "<hidden>", "note": "<hidden>"}');
    expect(item.examples[0].response.headers[0].value).toBe('<hidden>');
  });

  it('hides a credential by its shape in any text', () => {
    const { item } = prepare(request({}, { docs: `Use ${TOKEN} or https://ana:hunter22@db.test` }));
    expect(item.docs).toBe('Use <hidden> or https://ana:<hidden>@db.test');
  });

  it('keeps the name of an environment variable that holds a secret, without its value', () => {
    const { openCollection } = prepareForSharing({
      info: { name: 'C' },
      config: { environments: [{ name: 'Prod', variables: [{ name: 'host', value: 'https://x.test' }, { name: 'api_key', value: 'abc12345' }] }] }
    });
    expect(openCollection.config.environments[0].variables).toEqual([{ name: 'host', value: 'https://x.test' }, { name: 'api_key', secret: true }]);
  });

  it('leaves out proxy, certificates, sync settings and, unless asked for, scripts', () => {
    const scripts = [{ type: 'before-request', code: 'secretLogic()' }];
    const collection = {
      info: { name: 'C' },
      config: { proxy: { config: { auth: { password: 'proxy-pass' } } }, clientCertificates: [{ passphrase: 'cert-pass' }] },
      extensions: { bruno: { openapi: [{ sourceUrl: 'https://internal.test' }] } },
      request: { scripts },
      items: [request({}, { runtime: { scripts } })]
    };
    expect(JSON.stringify(prepareForSharing(collection).openCollection)).not.toMatch(/proxy-pass|cert-pass|internal|secretLogic/);
    expect(JSON.stringify(prepareForSharing(collection, { includeScripts: true }).openCollection)).toContain('secretLogic');
  });

  it('names variables the way a person would', () => {
    expect(['X-Api-Key', 'clientSecret', '***'].map(variableNameFor)).toEqual(['x_api_key', 'client_secret', 'secret']);
  });
});
