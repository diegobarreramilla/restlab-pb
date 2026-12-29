import { describe, expect, it } from '@jest/globals';
import { fieldsOf } from './fields';
import { pageToMarkdown } from './markdown';
import { authOf, buildModel, headersOf, interpolate, statusesOf, variablesFor, variablesIn } from './model';
import { readyRequest } from './request';
import { SNIPPET_LANGUAGES } from './snippets';

const http = (name: string, details: object = {}, rest: object = {}) => ({ info: { name }, http: { method: 'get', url: '{{host}}/x', ...details }, ...rest });
const collection = {
  info: { name: 'Shop' },
  config: { environments: [{ name: 'Prod', variables: [{ name: 'host', value: 'https://prod.test' }, { name: 'key', secret: true }] }] },
  extensions: { routejay: { globalVariables: [{ name: 'host', value: 'https://global.test' }] } },
  request: { headers: [{ name: 'X-Client', value: 'web' }, { name: 'Accept', value: 'a' }], auth: { type: 'bearer', token: '{{key}}' } },
  items: [
    { info: { name: 'Pedidos y más' }, request: { headers: [{ name: 'accept', value: 'b' }], auth: 'inherit' }, items: [http('Get', { auth: 'inherit' }), http('Get')] }
  ]
};
const model = buildModel(collection);
const [, inheriting, open] = model.pages;

describe('buildModel', () => {
  it('gives every page its own address, also with repeated names', () => {
    expect(model.pages.map((page) => page.id)).toEqual(['pedidos-y-mas', 'pedidos-y-mas/get', 'pedidos-y-mas/get-2']);
    expect(model.counts).toEqual({ requests: 2, folders: 1 });
  });

  it('merges headers from the outside in and says where each comes from', () => {
    expect(headersOf(model, open)).toEqual([
      { name: 'X-Client', value: 'web', from: 'Shop' },
      { name: 'accept', value: 'b', from: 'Pedidos y más' }
    ]);
  });

  it('solves inherited authentication, and leaves without it a request that has none', () => {
    expect(authOf(model, inheriting)).toEqual({ auth: { type: 'bearer', token: '{{key}}' }, from: 'Shop' });
    expect(authOf(model, open).auth).toBeNull();
  });

  it('applies the environment over the global one, and what the reader types over both', () => {
    expect(variablesFor(model, open, 'Prod').get('host')).toBe('https://prod.test');
    expect(variablesFor(model, open, '').get('host')).toBe('https://global.test');
    expect(variablesFor(model, open, 'Prod', new Map([['host', 'http://mine']])).get('host')).toBe('http://mine');
  });
});

describe('interpolate', () => {
  it('follows variables made of others and stops at one made of itself', () => {
    const variables = new Map([['a', '{{b}}/1'], ['b', 'x'], ['loop', '{{loop}}']]);
    expect(interpolate('{{a}} {{ missing }} {{loop}}', variables)).toBe('x/1 {{ missing }} {{loop}}');
    expect(variablesIn(['{{a}} {{loop}}'], variables)).toEqual(['a', 'b', 'loop']);
  });
});

describe('readyRequest', () => {
  const ready = (details: object, edits = {}, variables = new Map<string, string>()) => {
    const one = buildModel({ info: { name: 'C' }, items: [http('r', details)] });
    return readyRequest(one, one.pages[0], variables, edits);
  };

  it('fills the path, sends the enabled parameters and takes the edits of the reader', () => {
    const details = {
      url: 'https://x.test:8080/users/:id/:idea?q=a b&off=1',
      params: [{ name: 'id', value: '7', type: 'path' }, { name: 'q', value: 'a b', type: 'query' }, { name: 'off', value: '1', type: 'query', disabled: true }]
    };
    expect(ready(details).url).toBe('https://x.test:8080/users/7/:idea?q=a%20b');
    expect(ready(details, { params: new Map([['off', '2']]) }).url).toBe('https://x.test:8080/users/7/:idea?q=a%20b&off=2');
  });

  it('keeps a variable readable inside the query', () => {
    expect(ready({ url: 'https://x.test?q={{word}}', params: [{ name: 'q', value: '{{word}}', type: 'query' }] }).url).toBe('https://x.test?q={{word}}');
  });

  it('puts an API key where it is configured', () => {
    expect(ready({ url: 'https://x.test', auth: { type: 'apikey', key: 'k', value: 'v', placement: 'query' } }).url).toBe('https://x.test?k=v');
    expect(ready({ url: 'https://x.test', auth: { type: 'apikey', key: 'k', value: 'v', placement: 'header' } }).headers).toEqual([['k', 'v']]);
  });

  it('writes the body as code that keeps quotes and line breaks', () => {
    const request = ready({ method: 'POST', url: 'https://x.test', body: { type: 'json', data: '{"a":"it\'s"}' } });
    const snippet = (id: string) => SNIPPET_LANGUAGES.find((language) => language.id === id)?.write(request) ?? '';
    expect(snippet('curl')).toContain(`--data-raw '{"a":"it'\\''s"}'`);
    expect(snippet('javascript')).toContain('body: "{\\"a\\":\\"it\'s\\"}"');
    expect(snippet('python')).toContain('data="{\\"a\\":\\"it\'s\\"}".encode("utf-8")');
    expect(snippet('go')).toContain('strings.NewReader("{\\"a\\":\\"it\'s\\"}")');
    SNIPPET_LANGUAGES.forEach(({ write }) => expect(write(request)).toContain('application/json'));
  });
});

describe('fieldsOf', () => {
  it('reads names and types, with the items of a list as one', () => {
    expect(fieldsOf('{"id": {{id}}, "items": [{"sku": "A", "n": 1}, {"sku": "B", "n": 1.5}]}').map(({ path, type }) => `${path}: ${type}`)).toEqual([
      'id: null', 'items: array', 'items[].sku: string', 'items[].n: integer | number'
    ]);
  });

  it('finds none in a text that is not JSON', () => {
    expect(fieldsOf('hello')).toEqual([]);
  });
});

describe('answers and Markdown', () => {
  const example = (status: number, data: string) => ({ name: `case ${status}`, response: { status, statusText: 'S', body: { type: 'json', data } } });
  const withExamples = buildModel({ info: { name: 'C' }, items: [http('One', {}, { examples: [example(409, '{}'), example(200, '{"a|b": 1}')] }), http('Two', {}, { examples: [example(409, '{}')] })] });

  it('groups the answers of every request by status', () => {
    expect(statusesOf(withExamples.pages).map(({ status, uses }) => [status, uses.length])).toEqual([[200, 1], [409, 2]]);
  });

  it('writes a page an agent can read, with a fence no text can close', () => {
    const text = pageToMarkdown(withExamples, withExamples.pages[0]);
    expect(text).toContain('# One\n\n`GET {{host}}/x`');
    expect(text).toContain('**Example: case 409** (409 S)');
    expect(text).toContain('| `a\\|b` | integer |');
    const fenced = buildModel({ info: { name: 'C' }, items: [http('F', { body: { type: 'text', data: '```\nhi\n```' } })] });
    expect(pageToMarkdown(fenced, fenced.pages[0])).toContain('````\n```\nhi\n```\n````');
  });
});
