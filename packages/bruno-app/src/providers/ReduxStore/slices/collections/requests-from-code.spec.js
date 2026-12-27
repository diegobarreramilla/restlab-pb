import { configureStore } from '@reduxjs/toolkit';
import collectionsReducer from './index';
import { createRequestsFromCode } from './actions';

let mockNextId = 0;
jest.mock('nanoid', () => ({ nanoid: () => `n${mockNextId++}`, customAlphabet: () => () => `u${mockNextId++}` }));

const items = [
  { uid: 'f1', type: 'folder', name: 'Users', pathname: '/c/shop/people', items: [{ uid: 'r1', type: 'http-request', name: 'one', request: {} }] },
  { uid: 'r2', type: 'http-request', name: 'two', request: {} }
];
const proposed = (name, folder) => ({ id: name, name, filename: name, folder, request: { method: 'GET', path: `/${name}`, headers: [], params: [], auth: { mode: 'inherit' } } });

const run = (invoke, requests) => {
  window.ipcRenderer = { invoke };
  const store = configureStore({
    reducer: { collections: collectionsReducer },
    preloadedState: { collections: { collections: [{ uid: 'c1', pathname: '/c/shop', format: 'yml', items }] } }
  });
  return store.dispatch(createRequestsFromCode('c1', 'http://localhost:3000', requests));
};

describe('createRequestsFromCode', () => {
  afterEach(() => {
    delete window.ipcRenderer;
  });

  it('writes each request after the ones its folder has, creating a missing folder once', async () => {
    const invoke = jest.fn(async (channel, { pathname } = {}) => ({ pathname }));
    const result = await run(invoke, [proposed('a', 'Users'), proposed('b', 'orders'), proposed('c', 'orders'), proposed('d', '')]);
    expect(result).toEqual({ created: 4, failed: [] });

    const folders = invoke.mock.calls.filter(([channel]) => channel === 'renderer:new-folder').map(([, folder]) => folder);
    expect(folders).toEqual([{ pathname: '/c/shop/orders', folderData: { meta: { name: 'orders', seq: 3 }, request: { auth: { mode: 'inherit' } } }, format: 'yml' }]);
    const written = invoke.mock.calls.filter(([channel]) => channel === 'renderer:new-request').map(([, pathname, { seq, request }]) => [pathname, seq, request.url]);
    expect(written).toEqual([
      ['/c/shop/people/a.yml', 2, 'http://localhost:3000/a'],
      ['/c/shop/orders/b.yml', 1, 'http://localhost:3000/b'],
      ['/c/shop/orders/c.yml', 2, 'http://localhost:3000/c'],
      ['/c/shop/d.yml', 4, 'http://localhost:3000/d']
    ]);
  });

  it('goes on after one that cannot be written, and names it', async () => {
    const invoke = jest.fn(async (channel, pathname) => {
      if (pathname === '/c/shop/a.yml') throw new Error('disk full');
      return { pathname };
    });
    expect(await run(invoke, [proposed('a', ''), proposed('b', '')])).toEqual({ created: 1, failed: ['a'] });
  });
});
