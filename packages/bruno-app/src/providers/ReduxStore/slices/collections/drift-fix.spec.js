import { configureStore } from '@reduxjs/toolkit';
import collectionsReducer from './index';
import { applyDriftFix } from './actions';

let mockNextId = 0;
jest.mock('nanoid', () => ({ nanoid: () => `n${mockNextId++}`, customAlphabet: () => () => `u${mockNextId++}` }));

const saved = {
  uid: 'i1',
  type: 'http-request',
  name: 'one user',
  request: {
    method: 'GET',
    url: '{{host}}/users/:id?full=1',
    params: [
      { uid: 'q1', name: 'full', value: '1', description: 'everything', enabled: true, type: 'query' },
      { uid: 'p1', name: 'id', value: '7', description: 'who', enabled: true, type: 'path' }
    ],
    headers: [],
    body: { mode: 'none' }
  }
};

const storeWith = (item) => configureStore({
  reducer: { collections: collectionsReducer },
  preloadedState: { collections: { collections: [{ uid: 'c1', items: [item] }] } }
});

const itemIn = (store) => store.getState().collections.collections[0].items[0];

describe('applyDriftFix', () => {
  it('puts the method, the URL and the renamed parameter\'s value in the unsaved changes, and saves nothing', () => {
    const store = storeWith(saved);
    expect(store.dispatch(applyDriftFix('c1', 'i1', { method: 'PATCH', url: '{{host}}/users/:userId?full=1', params: [{ from: 'id', to: 'userId' }] }))).toBe(true);
    const item = itemIn(store);
    expect(item.request).toEqual(saved.request);
    expect(item.draft.request.method).toBe('PATCH');
    expect(item.draft.request.url).toBe('{{host}}/users/:userId?full=1');
    expect(item.draft.request.params).toEqual([saved.request.params[0], { ...saved.request.params[1], name: 'userId' }]);
  });

  it('touches no parameter when only the method changes', () => {
    const store = storeWith(saved);
    store.dispatch(applyDriftFix('c1', 'i1', { method: 'PATCH', url: saved.request.url, params: [] }));
    expect(itemIn(store).draft.request).toEqual({ ...saved.request, method: 'PATCH' });
  });

  it('moves values and descriptions together when two parameters swap names', () => {
    const params = [
      { uid: 'a', name: 'y', value: '1', description: 'first', enabled: true, type: 'path' },
      { uid: 'b', name: 'x', value: '2', description: 'second', enabled: true, type: 'path' }
    ];
    const store = storeWith({ ...saved, request: { ...saved.request, url: '{{h}}/a/:y/b/:x', params } });
    store.dispatch(applyDriftFix('c1', 'i1', { method: 'GET', url: '{{h}}/a/:x/b/:y', params: [{ from: 'y', to: 'x' }, { from: 'x', to: 'y' }] }));
    expect(itemIn(store).draft.request.params).toEqual([{ ...params[0], name: 'x' }, { ...params[1], name: 'y' }]);
  });

  it('replaces the URL of an unsaved change and keeps the rest of it, with the value the saved request had', () => {
    const draft = { ...saved, request: { ...saved.request, url: '{{host}}/users/9?other=2', params: [{ uid: 'q2', name: 'other', value: '2', enabled: true, type: 'query' }], headers: [{ uid: 'h1', name: 'A', value: 'b', enabled: true }] } };
    const store = storeWith({ ...saved, draft });
    store.dispatch(applyDriftFix('c1', 'i1', { method: 'GET', url: '{{host}}/users/:userId?full=1', params: [{ from: 'id', to: 'userId' }] }));
    const { request } = itemIn(store).draft;
    expect(request.headers).toEqual(draft.request.headers);
    expect(request.params).toEqual([
      expect.objectContaining({ name: 'full', value: '1', type: 'query' }),
      expect.objectContaining({ name: 'userId', value: '7', description: 'who', type: 'path' })
    ]);
  });

  it('does nothing for a request that is not there or without a fix', () => {
    const store = storeWith(saved);
    expect(store.dispatch(applyDriftFix('c1', 'missing', { method: 'GET', url: '/x', params: [] }))).toBe(false);
    expect(store.dispatch(applyDriftFix('c1', 'i1', null))).toBe(false);
    expect(itemIn(store).draft).toBeUndefined();
  });
});
