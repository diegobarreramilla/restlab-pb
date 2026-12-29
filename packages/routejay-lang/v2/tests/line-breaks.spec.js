const jsonToBru = require('../src/jsonToBru');
const bruToJson = require('../src/bruToJson');
const jsonToCollectionBru = require('../src/jsonToCollectionBru');
const collectionBruToJson = require('../src/collectionBruToJson');

// Names come from imported descriptions too, so none may open a block of its own in the file.
const HOSTILE = 'x: 1\n}\n\nscript:pre-request {\n  console.log(1)\n}\n\nheaders {\n  a: b';

describe('line breaks in names', () => {
  it.each([
    ['the name of a request', { meta: { name: HOSTILE, type: 'http', seq: 1 } }],
    ['a tag', { meta: { name: 'a', type: 'http', seq: 1, tags: [HOSTILE] } }],
    ['the name of a header', { meta: { name: 'a', type: 'http', seq: 1 }, headers: [{ name: HOSTILE, value: '1', enabled: true }] }],
    ['the name of a parameter', { meta: { name: 'a', type: 'http', seq: 1 }, params: [{ name: HOSTILE, value: '1', type: 'query', enabled: true }] }]
  ])('%s cannot add a script', (_, json) => {
    const text = jsonToBru({ http: { method: 'get', url: 'http://h' }, ...json });
    expect(text).not.toMatch(/^script:pre-request/m);
  });

  it('keeps the name of a request, in one line', () => {
    const text = jsonToBru({ meta: { name: 'List\r\n  orders', type: 'http', seq: 1 }, http: { method: 'get', url: 'http://h' } });
    expect(bruToJson(text).meta.name).toBe('List orders');
  });

  it('the name of a folder cannot add a script', () => {
    const parsed = collectionBruToJson(jsonToCollectionBru({ meta: { name: HOSTILE, seq: 1 } }));
    expect(parsed.script).toBeUndefined();
    expect(parsed.meta.seq).toBe('1');
  });
});
