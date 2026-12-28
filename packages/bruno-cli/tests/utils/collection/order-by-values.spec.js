const { describe, it, expect } = require('@jest/globals');
const { orderByValues } = require('../../../src/utils/collection');

const request = (name, { url = '', gives = [], tests = '' } = {}) => ({
  name,
  type: 'http-request',
  pathname: `/shop/${name}.bru`,
  request: { url, method: 'GET', headers: [], vars: { req: [], res: gives.map((one) => ({ name: one, value: 'res.body.x', enabled: true })) }, script: {}, tests }
});

const names = ({ requestItems }) => requestItems.map(({ name }) => name);

describe('orderByValues', () => {
  const list = request('list', { url: '/orders?token={{token}}' });
  const login = request('login', { gives: ['token'] });
  const health = request('health');

  it('sends a request after the one that gives it a value, and says so', () => {
    const items = [health, { type: 'folder', name: 'orders', pathname: '/shop/orders', items: [list] }, login];
    const ordered = orderByValues([list, health, login], { items });

    expect(names(ordered)).toEqual(['login', 'list', 'health']);
    expect(ordered.fixed).toEqual([{ item: list, giver: login, name: 'token' }]);
  });

  it('reads what the headers of the collection use', () => {
    const plain = request('plain');
    const root = { request: { headers: [{ name: 'Authorization', value: 'Bearer {{token}}', enabled: true }] } };

    expect(names(orderByValues([plain, login], { root, items: [plain, login] }))).toEqual(['login', 'plain']);
  });

  it('changes nothing when the giver is not in the run, or when two requests need each other', () => {
    expect(names(orderByValues([list, health], { items: [list, health, login] }))).toEqual(['list', 'health']);

    const a = request('a', { url: '{{b}}', gives: ['a'] });
    const b = request('b', { url: '{{a}}', gives: ['b'] });
    expect(names(orderByValues([a, b], { items: [a, b] }))).toEqual(['a', 'b']);
  });

  it('still sends twice a request that was asked for twice', () => {
    expect(names(orderByValues([list, login, list], { items: [list, login] }))).toEqual(['login', 'list', 'list']);
  });
});
