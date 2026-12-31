const bruToJson = require('../src/bruToJson');
const jsonToBru = require('../src/jsonToBru');
const collectionBruToJson = require('../src/collectionBruToJson');
const jsonToCollectionBru = require('../src/jsonToCollectionBru');
const envToJson = require('../src/envToJson');
const jsonToEnv = require('../src/jsonToEnv');

const toCrlf = (text) => text.replace(/\n/g, '\r\n');
const headers = [{ name: 'X-Note', value: 'one\ntwo', enabled: true }];

describe('files with CRLF line endings', () => {
  it.each([
    ['request', bruToJson, jsonToBru({
      meta: { name: 'a', type: 'http', seq: 1 },
      http: { method: 'post', url: 'http://h', body: 'formUrlEncoded' },
      headers,
      body: { formUrlEncoded: [{ name: 'text', value: 'one\ntwo', enabled: true }] },
      docs: 'one\ntwo'
    })],
    ['collection', collectionBruToJson, jsonToCollectionBru({ headers })],
    ['environment', envToJson, jsonToEnv({ variables: [{ name: 'key', value: 'one\ntwo', enabled: true }] })]
  ])('a %s reads the same as in LF', (_kind, parse, text) => {
    expect(text).toContain('\'\'\'');
    expect(parse(toCrlf(text))).toEqual(parse(text));
  });
});
