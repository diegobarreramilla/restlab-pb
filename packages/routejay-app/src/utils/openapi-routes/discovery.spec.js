jest.mock('nanoid', () => {
  let counter = 0;
  const next = () => String(counter++).padStart(21, '0');
  return { nanoid: next, customAlphabet: () => next };
});

import { canLookFor, discoveredRoutes, forgetDiscoveredRoutes, lookForRoutes, serverOriginOf } from './discovery';

const spec = { openapi: '3.0.0', info: { title: 'T', version: '1' }, paths: { '/users': { get: {} } } };
const ipcAnswering = (answer) => ({ invoke: jest.fn().mockResolvedValue(answer) });

describe('serverOriginOf', () => {
  it.each([
    ['http://localhost:3000/us', 'http://localhost:3000'],
    ['localhost:3000/', 'http://localhost:3000'],
    ['https://api.test/v1/users?x=1', 'https://api.test'],
    ['/users', null],
    ['', null],
    ['ftp://files.test/x', null]
  ])('%s', (typed, origin) => {
    expect(serverOriginOf(typed)).toBe(origin);
  });

  it('fills in the variables of the server, and gives up when one has no value', () => {
    expect(serverOriginOf('{{host}}/users', () => 'http://127.0.0.1:8000')).toBe('http://127.0.0.1:8000');
    expect(serverOriginOf('{{host}}/users', (text) => text)).toBeNull();
  });
});

describe('lookForRoutes', () => {
  beforeEach(forgetDiscoveredRoutes);
  const ORIGIN = 'http://localhost:8000';

  it('remembers the routes of a server, so it is asked once', async () => {
    const ipc = ipcAnswering({ spec, url: `${ORIGIN}/openapi.json` });

    const { routes } = await lookForRoutes(ORIGIN, { ipc, collection: { uid: 'c1', pathname: '/work/api' } });

    expect(ipc.invoke).toHaveBeenCalledWith('renderer:discover-openapi-spec', { baseUrl: ORIGIN, collectionUid: 'c1', collectionPath: '/work/api' });
    expect(routes.map((route) => `${route.method} ${route.path}`)).toEqual(['GET /users']);
    expect(discoveredRoutes(ORIGIN)).toBe(routes);
    expect(canLookFor(ORIGIN)).toBe(false);
    expect(discoveredRoutes('http://localhost:9000')).toEqual([]);
  });

  it('does not offer again a server that has no description', async () => {
    expect(await lookForRoutes(ORIGIN, { ipc: ipcAnswering({ error: 'not-found' }) })).toEqual({ error: 'not-found' });
    expect(canLookFor(ORIGIN)).toBe(false);
  });

  it('lets a server that did not answer be asked again', async () => {
    expect(await lookForRoutes(ORIGIN, { ipc: { invoke: jest.fn().mockRejectedValue(new Error('gone')) } })).toEqual({ error: 'unreachable' });
    expect(canLookFor(ORIGIN)).toBe(true);
  });
});
