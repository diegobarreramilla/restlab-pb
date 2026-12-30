import { configureStore } from '@reduxjs/toolkit';
import { findConnections } from 'utils/journey/connections';
import collectionsReducer from './index';
import { connectRequests } from './actions';

let mockNextId = 0;
jest.mock('nanoid', () => ({ nanoid: () => `n${mockNextId++}`, customAlphabet: () => () => `u${mockNextId++}` }));

const request = (uid, method, url, response) => ({
  uid, name: uid, type: 'http-request', request: { method, url, headers: [], params: [], body: { mode: 'none' }, vars: { req: [], res: [] } }, response
});

describe('connectRequests', () => {
  it('leaves the connection as unsaved changes, with the value ready and nothing left to find', () => {
    const items = [request('create', 'POST', '/orders', { status: 201, data: { id: 'ord-8841' } }), request('read', 'GET', '/orders/ord-8841')];
    const store = configureStore({
      reducer: { collections: collectionsReducer },
      preloadedState: { collections: { collections: [{ uid: 'c1', root: {}, environments: [], items }] } }
    });
    const collectionNow = () => store.getState().collections.collections[0];

    expect(store.dispatch(connectRequests('c1', findConnections(collectionNow())))).toEqual(['create', 'read']);
    const [create, read] = collectionNow().items;
    expect(read.request.url).toBe('/orders/ord-8841');
    expect(read.draft.request.url).toBe('/orders/{{orderId}}');
    expect(create.draft.request.vars.res[0]).toMatchObject({ name: 'orderId', value: 'res.body.id' });
    expect(collectionNow().runtimeVariables).toEqual({ orderId: 'ord-8841' });
    expect(findConnections(collectionNow())).toEqual([]);
  });
});
