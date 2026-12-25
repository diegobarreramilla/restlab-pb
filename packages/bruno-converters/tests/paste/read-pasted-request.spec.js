import { describe, expect, it } from '@jest/globals';
import { readPastedRequest } from '../../src/paste/read-pasted-request';

const brief = (text) => {
  const request = readPastedRequest(text);
  return request && [request.method, request.url];
};
const header = (request, name) => request.headers.find((entry) => entry.name.toLowerCase() === name)?.value;

describe('readPastedRequest', () => {
  it('reads what Chrome copies as fetch', () => {
    const request = readPastedRequest(`fetch("https://api.test/users?a=1", {
  "headers": { "accept": "*/*", "authorization": "Bearer abc", "content-type": "application/json", "sec-ch-ua": "\\"Chromium\\"" },
  "referrer": "https://site.test/",
  "body": "{\\"name\\":\\"Ana\\"}",
  "method": "POST",
  "mode": "cors"
});`);
    expect(request).toMatchObject({ method: 'POST', url: 'https://api.test/users?a=1', data: '{"name":"Ana"}' });
    expect(header(request, 'authorization')).toBe('Bearer abc');
    expect(header(request, 'referer')).toBe('https://site.test/');
    expect(header(request, 'sec-ch-ua')).toBeUndefined();
  });

  it('reads a fetch written in code, with a variable where a value is not known', () => {
    const request = readPastedRequest('const res = await fetch(`${process.env.API_URL}/users/${user.id}`, { method: "PUT", headers: new Headers({ "X-Key": key }), body: JSON.stringify({ name: "Ana", age: -1, tags: ["a"], owner: ownerId }) });\nconst data = await res.json();');
    expect(request).toMatchObject({ method: 'PUT', url: '{{API_URL}}/users/{{id}}' });
    expect(header(request, 'x-key')).toBe('{{key}}');
    expect(JSON.parse(request.data)).toEqual({ name: 'Ana', age: -1, tags: ['a'], owner: '{{ownerId}}' });
  });

  it('never runs what was pasted', () => {
    globalThis.pasted = false;
    readPastedRequest('fetch((() => { globalThis.pasted = true; return "https://a.test" })(), { body: (globalThis.pasted = true) })');
    readPastedRequest('fetch("https://a.test", { method: globalThis.pasted = true, headers: { ...(globalThis.pasted = true) } })');
    expect(globalThis.pasted).toBe(false);
    delete globalThis.pasted;
  });

  it('reads a raw HTTP message', () => {
    const request = readPastedRequest('POST /login?x=1 HTTP/1.1\r\nHost: api.test\r\nContent-Type: application/json\r\nContent-Length: 13\r\n\r\n{"a":\r\n\r\n"b"}');
    expect(request).toEqual({ method: 'POST', url: 'https://api.test/login?x=1', headers: [{ name: 'Content-Type', value: 'application/json' }], data: '{"a":\n\n"b"}' });
    expect(brief('GET /a HTTP/1.1\nHost: localhost:3000')).toEqual(['GET', 'http://localhost:3000/a']);
    expect(brief('GET https://a.test/x\nAccept: */*')).toEqual(['GET', 'https://a.test/x']);
    expect(brief('DELETE /users/3')).toEqual(['DELETE', '/users/3']);
  });

  it('reads an entry of a recording, form fields included', () => {
    const request = readPastedRequest(JSON.stringify({ request: {
      method: 'post', url: 'https://a.test/f', headers: [{ name: 'Content-Type', value: 'multipart/form-data; boundary=X' }],
      postData: { text: '--X\r\nContent-Disposition: form-data; name="a"\r\n\r\n1\r\n--X--' }
    } }));
    expect(request).toMatchObject({ method: 'POST', url: 'https://a.test/f', data: [{ name: 'a', type: 'text', value: '1' }] });
    expect(header(request, 'content-type')).toBe('multipart/form-data');
  });

  it.each([
    ['nginx', '10.0.0.1 - - [25/Dec/2026:10:00:00 +0000] "GET /users?page=2 HTTP/1.1" 500 12 "-" "curl/8"', ['GET', '/users?page=2']],
    ['uvicorn', 'INFO:     127.0.0.1:52000 - "POST /items HTTP/1.1" 422 Unprocessable Entity', ['POST', '/items']],
    ['morgan', '\u001b[0mGET /users \u001b[31m500\u001b[0m 3.1 ms - 20\u001b[0m', ['GET', '/users']],
    ['Rails-like', '[web] PATCH /a/b 404 in 3ms', ['PATCH', '/a/b']],
    ['pino', '{"level":30,"req":{"id":1,"method":"GET","url":"/health"},"msg":"done"}', ['GET', '/health']]
  ])('reads a line of a %s log', (name, line, expected) => expect(brief(line)).toEqual(expected));

  it.each([
    'https://api.test/users?q=GET /x',
    '{{baseUrl}}/users',
    '/users/1',
    'GET',
    'Get the /users list',
    'please GET /users and tell me',
    'fetch the users',
    'fetch(',
    'prefetch("https://a.test")',
    '{"method":"GET"}',
    '{"name":"Ana","path":"home"}',
    'POST /a HTTP/1.1\nthis is not a header line',
    '',
    '   '
  ])('leaves other text alone: %j', (text) => expect(readPastedRequest(text)).toBeNull());

  it('leaves alone what is not text', () => expect(readPastedRequest(undefined)).toBeNull());
});
