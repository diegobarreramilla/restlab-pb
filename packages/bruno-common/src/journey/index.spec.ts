import { giverOf, readJourney, runOrderOf, stepsBefore } from './index';

const request = (uid: string, url = '', gives: string[] = []) => ({
  uid,
  type: 'http-request',
  request: { url, method: 'GET', vars: { res: gives.map((name) => ({ name, enabled: true })) } }
});

describe('the journey of a collection', () => {
  const collection = {
    items: [
      request('pay', '/pay/{{orderId}}'),
      request('create', '/orders?token={{token}}', ['orderId']),
      request('login', '/login', ['token'])
    ]
  };

  it('says who gives each value and what goes before', () => {
    const index = readJourney(collection);

    expect(giverOf(index, 'orderId', 'pay')).toBe('create');
    expect(stepsBefore(index, 'pay')).toEqual(['login', 'create']);
  });

  it('orders a run by what each request needs', () => {
    expect(runOrderOf(readJourney(collection), ['pay', 'create', 'login']).order).toEqual(['login', 'create', 'pay']);
  });

  it('reads the requests of a .yml collection, which come with an empty list of items', () => {
    const items = collection.items.map((item) => ({ ...item, items: [] }));

    expect(runOrderOf(readJourney({ items }), ['pay', 'create', 'login']).order).toEqual(['login', 'create', 'pay']);
  });

  it('gives an empty journey to an empty collection', () => {
    expect(readJourney(undefined).nodes.size).toBe(0);
  });
});
