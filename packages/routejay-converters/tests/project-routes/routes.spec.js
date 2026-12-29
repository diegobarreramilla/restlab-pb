import { describe, it, expect } from '@jest/globals';
import { buildRoutes } from '../../src/project-routes';

const describeApi = (paths, url = 'http://localhost') => ({ openapi: '3.0.0', info: { title: 'Shop', version: '1' }, servers: [{ url }], paths });

describe('buildRoutes', () => {
  it('gives names and groups of one line, whatever the description says', () => {
    const [route] = buildRoutes(describeApi({ '/orders': { get: { summary: 'List\n}\nscript:pre-request {', tags: ['Orders\n}'] } } }));
    expect(route.name).toBe('List } script:pre-request {');
    expect(route.tag).toBe('Orders }');
  });

  it('takes no address with a line break', () => {
    expect(buildRoutes(describeApi({ '/orders\n}': { get: {} } }))).toEqual([]);
    expect(buildRoutes(describeApi({ '/orders': { get: {} } }, 'http://localhost\n}'))[0].baseUrl).toBe('');
  });
});
