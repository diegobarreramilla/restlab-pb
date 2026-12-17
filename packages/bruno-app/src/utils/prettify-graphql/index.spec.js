import { loadGraphqlFormatter, formatGraphqlQuery, isGraphqlFormatterReady } from './index';

describe('formatGraphqlQuery', () => {
  beforeAll(() => loadGraphqlFormatter());

  it('is ready once loaded', () => {
    expect(isGraphqlFormatterReady()).toBe(true);
  });

  it('formats a query and keeps empty selection sets and input objects', () => {
    expect(formatGraphqlQuery('query { user(input: {}) { id posts {} } }')).toBe('query {\n  user(input: {}) {\n    id\n    posts {\n    }\n  }\n}\n');
  });

  it('throws on a query that does not parse', () => {
    expect(() => formatGraphqlQuery('query { user(')).toThrow();
  });
});
