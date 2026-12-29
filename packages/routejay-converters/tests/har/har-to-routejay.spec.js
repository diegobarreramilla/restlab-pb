import { describe, expect, it } from '@jest/globals';
import { harToRoutejay, harToRoutejayWithReport, isHar } from '../../src/har/har-to-routejay';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVPmB92K27uhbUJU1p1r';
const SESSION = 's%3Aq8Zr2Lk9Vn4Xb7Tc1Wd5Yf3';
const CSRF = 'Zk93hTq81LmPw72Xc55Bn';
const PASSWORD = 'correct-horse-9';

const toHeaders = (headers) => Object.entries(headers).map(([name, value]) => ({ name, value }));
const call = ({ method = 'GET', url, headers = {}, cookies = [], postData, mimeType = 'application/json', type = 'xhr' }) => ({
  ...(type && { _resourceType: type }),
  request: { method, url, httpVersion: 'http/2.0', headers: toHeaders(headers), cookies, queryString: [], ...(postData && { postData }) },
  response: { status: 200, headers: [], cookies: [], content: { mimeType, text: `{"token":"${JWT}"}` } }
});
const har = (...entries) => ({ log: { version: '1.2', creator: { name: 'test' }, entries } });
const flatten = (items) => items.flatMap((item) => (item.items ? flatten(item.items) : [item]));

const chrome = har(
  call({ url: 'https://shop.test/', type: 'document', mimeType: 'text/html' }),
  call({ url: 'https://shop.test/app.css', type: 'stylesheet', mimeType: 'text/css' }),
  call({ url: 'https://shop.test/logo.png', type: 'image', mimeType: 'image/png' }),
  call({ method: 'OPTIONS', url: 'https://api.shop.test/orders', type: 'preflight' }),
  call({
    method: 'POST',
    url: 'https://api.shop.test/login?next=%2Fhome',
    headers: { ':authority': 'api.shop.test', 'content-type': 'application/json', 'sec-fetch-mode': 'cors', 'user-agent': 'x', 'x-csrf-token': CSRF, 'x-tenant': 'acme' },
    postData: { mimeType: 'application/json', text: `{"email":"ana@shop.test","password":"${PASSWORD}","pin":4821,"account":12345678901234567890}` }
  }),
  call({ url: 'https://api.shop.test/orders?page=1&_=1700000000', headers: { authorization: `Bearer ${JWT}`, cookie: `sid=${SESSION}; theme=dark` } }),
  call({ url: 'https://api.shop.test/orders?page=1&_=1700000099', headers: { authorization: `Bearer ${JWT}`, cookie: `sid=${SESSION}; theme=dark` } }),
  call({ url: 'https://api.shop.test/orders?page=2', headers: { authorization: `Bearer ${JWT}` } }),
  call({ url: `https://files.test/download/${JWT}?access_token=${JWT}&x=${SESSION}` })
);

const firefox = har(
  call({ url: 'https://shop.test/app.js', type: null, mimeType: 'application/javascript' }),
  call({ url: 'https://shop.test/index', type: null, mimeType: 'text/html; charset=utf-8' }),
  call({
    method: 'POST',
    url: 'https://shop.test/session',
    type: null,
    headers: { 'Host': 'shop.test', 'Content-Type': 'application/x-www-form-urlencoded' },
    cookies: [{ name: 'sid', value: SESSION }],
    postData: { mimeType: 'application/x-www-form-urlencoded', params: [{ name: 'user', value: 'ana%20b' }, { name: 'password', value: PASSWORD }], text: `user=ana%20b&password=${PASSWORD}` }
  }),
  call({
    method: 'POST',
    url: 'https://shop.test/avatar',
    type: null,
    headers: { 'Content-Type': 'multipart/form-data; boundary=XX' },
    postData: { mimeType: 'multipart/form-data; boundary=XX', params: [], text: '--XX\r\nContent-Disposition: form-data; name="title"\r\n\r\nMe\r\n--XX\r\nContent-Disposition: form-data; name="photo"; filename="me.png"\r\nContent-Type: image/png\r\n\r\nbinary\r\n--XX--\r\n' }
  })
);

describe('HAR import', () => {
  it('knows a recording from other files', () => {
    expect(isHar(chrome)).toBe(true);
    [null, undefined, [], {}, { log: {} }, { log: { entries: {} } }, { info: {}, item: [] }].forEach((data) => expect(isHar(data)).toBe(false));
  });

  it('keeps the API calls of a Chrome recording once each, by host', () => {
    const { collection, issues, totalItems } = harToRoutejayWithReport(chrome);
    expect(collection.name).toBe('api.shop.test');
    expect(collection.items.map(({ name, items }) => [name, items.map((item) => item.name)])).toEqual([
      ['api.shop.test', ['POST /login', 'GET /orders', 'GET /orders (2)']],
      ['files.test', ['GET /download/secret']]
    ]);
    expect(totalItems).toBe(4);
    expect(issues.map(({ code, values }) => [code, values.count])).toEqual([['HAR_SECRETS_LEFT_OUT', undefined], ['HAR_PAGE_RESOURCES', 4], ['HAR_REPEATED', 1]]);
  });

  it.each([['Chrome', chrome], ['Firefox', firefox]])('leaves no credential of a %s recording anywhere', (name, recording) => {
    const text = JSON.stringify(harToRoutejayWithReport(recording));
    [JWT, SESSION, decodeURIComponent(SESSION), CSRF, PASSWORD, '4821'].forEach((secret) => expect(text).not.toContain(secret));
  });

  it('puts the credentials in secret variables without a value', () => {
    const [environment] = harToRoutejay(chrome).environments;
    const variables = environment.variables.filter(({ secret }) => secret);
    expect(variables.map(({ name }) => name)).toEqual(expect.arrayContaining(['password', 'pin', 'x-csrf-token', 'token', 'cookie', 'access_token']));
    expect(variables.every(({ value }) => value === '')).toBe(true);
    expect(environment.variables.filter(({ secret }) => !secret).map(({ name, value }) => [name, value])).toEqual([['baseUrl', 'https://api.shop.test'], ['baseUrl_2', 'https://files.test']]);
  });

  it('keeps what the API reads and drops what the browser adds', () => {
    const [login, orders] = flatten(harToRoutejay(chrome).items);
    expect(login.request.url).toBe('{{baseUrl}}/login?next=%2Fhome');
    expect(login.request.headers.map(({ name, value }) => [name, value])).toEqual([['content-type', 'application/json'], ['x-csrf-token', '{{x-csrf-token}}'], ['x-tenant', 'acme']]);
    expect(orders.request.auth).toMatchObject({ mode: 'bearer', bearer: { token: '{{token}}' } });
    expect(orders.request.headers.map(({ name, value }) => [name, value])).toEqual([['Cookie', '{{cookie}}']]);
  });

  it('does not change a number that JavaScript cannot hold', () => {
    const [login] = flatten(harToRoutejay(chrome).items);
    expect(login.request.body.json).toContain('12345678901234567890');
    expect(login.request.body.json).toContain('"pin":{{pin}}');
  });

  it('reads forms and uploads of a Firefox recording', () => {
    const { collection, issues } = harToRoutejayWithReport(firefox);
    const [session, avatar] = collection.items;
    expect(collection.items).toHaveLength(2);
    expect(session.request.body.formUrlEncoded.map(({ name, value }) => [name, value])).toEqual([['user', 'ana b'], ['password', '{{password}}']]);
    expect(avatar.request.body.multipartForm.map(({ name, type, value }) => [name, type, value])).toEqual([['title', 'text', 'Me'], ['photo', 'file', []]]);
    expect(issues.some(({ code, values }) => code === 'HAR_FILE_NOT_RECORDED' && values.name === 'me.png')).toBe(true);
  });

  it('gives each host its own variables', () => {
    const { items, environments } = harToRoutejay(har(
      call({ url: 'https://a.test/x', headers: { Authorization: 'Bearer aaaaaaaa' } }),
      call({ url: 'https://b.test/x', headers: { Authorization: 'Bearer bbbbbbbb' } })
    ));
    expect(flatten(items).map(({ request }) => request.auth.bearer.token)).toEqual(['{{token}}', '{{token_b_test}}']);
    expect(environments[0].variables.filter(({ secret }) => secret)).toHaveLength(2);
  });

  it('imports a GraphQL call as GraphQL and hides what its variables hold', () => {
    const [login] = harToRoutejay(har(call({
      method: 'POST',
      url: 'https://a.test/graphql',
      postData: { mimeType: 'application/json', text: JSON.stringify({ operationName: 'Login', query: 'mutation Login($i: I!) { login(input: $i, token: "abc-123") { id } }', variables: { i: { password: PASSWORD, name: 'ana' } } }) }
    }))).items;
    expect(login).toMatchObject({ name: 'Login', type: 'graphql-request', request: { body: { mode: 'graphql' } } });
    expect(login.request.body.graphql.query).toContain('token: "{{token}}"');
    expect(JSON.parse(login.request.body.graphql.variables)).toEqual({ i: { password: '{{password}}', name: 'ana' } });
  });

  it('hides credentials in XML, text, nested JSON, Basic auth and the address', () => {
    const post = (mimeType, text, url = 'https://a.test/x') => call({ method: 'POST', url, postData: { mimeType, text } });
    const text = JSON.stringify(harToRoutejay(har(
      post('text/xml', `<e><wsse:Password Type="t">${PASSWORD}</wsse:Password><Name>ana</Name></e>`),
      post('text/plain', `user=ana&password=${PASSWORD}`),
      post('application/json', JSON.stringify({ payload: JSON.stringify({ api_key: PASSWORD }) })),
      post('application/json', `{"broken": true, "secret": "${PASSWORD}"`),
      call({ url: 'https://a.test/basic', headers: { Authorization: `Basic ${btoa(`ana:${PASSWORD}`)}` } }),
      call({ url: `https://ana:${PASSWORD}@a.test/inline` })
    )));
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain(btoa(`ana:${PASSWORD}`));
    expect(text).toContain('<Name>ana</Name>');
  });

  it.each([['text/plain', 'a.b'], ['application/xml', 'aB3']])('reads a long body without delay: %s', (mimeType, word) => {
    const start = Date.now();
    harToRoutejay(har(call({ method: 'POST', url: 'https://a.test/x', postData: { mimeType, text: word.repeat(100000) } })));
    expect(Date.now() - start).toBeLessThan(2000);
  });

  it('keeps the pages when the recording has nothing else', () => {
    expect(harToRoutejay(har(call({ url: 'https://a.test/list', type: 'document', mimeType: 'text/html' }))).items.map(({ name }) => name)).toEqual(['GET /list']);
  });

  it('says so when there is nothing to import, and survives odd entries', () => {
    expect(() => harToRoutejay(har())).toThrow('no API requests');
    expect(() => harToRoutejay({})).toThrow('not a HAR');
    expect(harToRoutejay(har(null, {}, { request: {} }, { request: { url: 'nope' } }, { request: { url: 'data:text/plain,x', method: 'GET' } }, { request: { url: 'https://a.test/ok' } })).items).toHaveLength(1);
  });
});
