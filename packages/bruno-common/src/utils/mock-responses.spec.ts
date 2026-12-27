import { buildMockResponsesFromExamples, buildPlaceholderResponses, collectCollectionExamples, isUntouchedPlaceholder } from './mock-responses';

const example = (name: string, url?: string, params: any[] = []) => ({
  name,
  ...(url ? { request: { url, method: 'GET', params } } : {}),
  response: { status: 200, body: { type: 'json', content: `"${name}"` } }
});

const request = (name: string, url: string, examples: any[] = [], method = 'GET') => ({
  type: 'http-request', name, pathname: `/api/${name}.bru`, request: { url, method }, examples
});

const responsesFor = (item: any) => buildMockResponsesFromExamples(collectCollectionExamples({ items: [item] }));

describe('simulated responses from the examples of a collection', () => {
  it('tells apart the examples of one route by their query', () => {
    const responses = responsesFor(request('search', '{{host}}/search', [
      example('all', '{{host}}/search?tipo=a'),
      example('b', '{{host}}/search?tipo=b'),
      example('c', '{{host}}/search', [{ name: 'tipo', value: 'c', enabled: true, type: 'query' }, { name: 'off', value: '1', enabled: false }])
    ]));

    expect(responses.map(({ rules }) => rules.conditions)).toEqual([
      [],
      [{ target: 'query', key: 'tipo', operator: 'equals', value: 'b' }],
      [{ target: 'query', key: 'tipo', operator: 'equals', value: 'c' }]
    ]);
  });

  it('adds no rule for what does not tell them apart', () => {
    const responses = responsesFor(request('list', '/list', [
      example('one', '/list?page=1&size=5'),
      example('two', '/list?page={{page}}&size=5'),
      example('three')
    ]));
    expect(responses.every(({ rules }) => rules.conditions.length === 0)).toBe(true);
  });
});

describe('placeholders for requests without examples', () => {
  const collection = {
    items: [
      { type: 'folder', items: [request('users', '{{host}}/users', [example('ok')]), request('users again', '/users')] },
      request('create', '/users', [], 'POST'),
      request('create again', '/users', [], 'POST'),
      { type: 'graphql-request', name: 'graph', request: { url: '/graphql', method: 'POST' } }
    ]
  };

  it('gives one to each route that has no response', () => {
    const responses = buildMockResponsesFromExamples(collectCollectionExamples(collection));
    const placeholders = buildPlaceholderResponses(collection, responses);

    expect(placeholders.map(({ name, request: { method, url } }) => [name, method, url])).toEqual([['create (mock)', 'POST', '/users']]);
    expect(placeholders[0].response).toMatchObject({ status: 200, body: { type: 'json', content: '{}' } });
  });

  it('knows a placeholder from a response someone changed', () => {
    const [placeholder] = buildPlaceholderResponses(collection);
    expect(isUntouchedPlaceholder(placeholder)).toBe(true);
    expect(isUntouchedPlaceholder({ ...placeholder, response: { ...placeholder.response, status: 201 } })).toBe(false);
    expect(isUntouchedPlaceholder({ ...placeholder, copiedFrom: { exampleName: 'ok', requestPathname: '/x' } })).toBe(false);
    expect(isUntouchedPlaceholder({ ...placeholder, copiedFrom: undefined })).toBe(false);
  });
});
