import { getPastedRequest } from './index';

const FETCH = (body, contentType) => `fetch("https://a.test/x", ${JSON.stringify({ method: 'POST', headers: contentType ? { 'content-type': contentType } : {}, body })})`;

describe('getPastedRequest', () => {
  it('still reads cURL', () => {
    expect(getPastedRequest('curl -X PUT https://a.test/x -H "A: 1"')).toMatchObject({ method: 'put', url: 'https://a.test/x', headers: [{ name: 'A', value: '1', enabled: true }] });
  });

  it.each([
    ['application/json', '{"a":1}', { mode: 'json', json: '{\n  "a": 1\n}' }],
    ['', '{"a":1}', { mode: 'json' }],
    ['application/xml', '<a/>', { mode: 'xml', xml: '<a/>' }],
    ['application/x-www-form-urlencoded', 'a=1&a=2%203', { mode: 'formUrlEncoded', formUrlEncoded: [{ name: 'a', value: '1', enabled: true }, { name: 'a', value: '2 3', enabled: true }] }],
    ['application/x-unknown', 'hello', { mode: 'text', text: 'hello' }]
  ])('puts a %s body where the editor shows it', (contentType, body, expected) => {
    expect(getPastedRequest(FETCH(body, contentType)).body).toMatchObject(expected);
  });

  it('leaves the file of an upload to be chosen', () => {
    const text = 'POST /up HTTP/1.1\nHost: a.test\nContent-Type: multipart/form-data; boundary=X\n\n--X\nContent-Disposition: form-data; name="f"; filename="a.png"\n\nbytes\n--X--';
    expect(getPastedRequest(text).body).toMatchObject({ mode: 'multipartForm', multipartForm: [{ name: 'f', type: 'file', value: [] }] });
  });

  it('reads GraphQL for a GraphQL request', () => {
    expect(getPastedRequest(FETCH('{"query":"{ me { id } }"}', 'application/json'), { requestType: 'graphql-request' }).body).toMatchObject({ mode: 'graphql', graphql: { query: '{ me { id } }', variables: '{}' } });
  });

  it('keeps the server of the request when a log only gives the path', () => {
    const line = '"GET /users?page=2 HTTP/1.1" 500 12';
    expect(getPastedRequest(line, { currentUrl: '{{baseUrl}}/old' }).url).toBe('{{baseUrl}}/users?page=2');
    expect(getPastedRequest(line, { currentUrl: 'http://localhost:3000/old?x=1' }).url).toBe('http://localhost:3000/users?page=2');
    expect(getPastedRequest(line, { currentUrl: 'old' }).url).toBe('/users?page=2');
  });

  it('is not a request', () => {
    ['https://a.test/users', '{{baseUrl}}/x', 'hello', ''].forEach((text) => expect(getPastedRequest(text)).toBeNull());
  });
});
