import { changesToConnect, findConnections } from './connections';

let mockNextId = 0;
jest.mock('nanoid', () => ({ nanoid: () => `n${mockNextId++}`, customAlphabet: () => () => `u${mockNextId++}` }));

const request = (uid, method, url, { response, vars = [], ...rest } = {}) => ({
  uid,
  name: uid,
  type: 'http-request',
  request: { method, url, headers: [], params: [], body: { mode: 'none' }, auth: { mode: 'none' }, vars: { req: [], res: vars }, ...rest },
  ...(response ? { response: { status: 200, data: response } } : {})
});
const collectionOf = (...items) => ({ uid: 'c', root: {}, environments: [], items });
const json = (text) => ({ mode: 'json', json: text });
const summary = (collection) => findConnections(collection)
  .map(({ giver, receiver, expression, name, isDoubtful, places }) => [giver.uid, receiver.uid, expression, name, isDoubtful, places.map(({ id }) => id.split(':')[0])]);
const accept = (collection) => changesToConnect(collection, findConnections(collection));

describe('findConnections', () => {
  test('joins the fixed values of the URL, the query, the headers, the auth and the body with the answer that has them', () => {
    const collection = collectionOf(
      request('login', 'POST', '/login', { response: { access_token: 'abc123def' } }),
      request('create', 'POST', '/orders', { response: { id: 'ord-8841' }, headers: [{ name: 'Authorization', value: 'Bearer abc123def', enabled: true }] }),
      request('read', 'GET', 'http://localhost:3000/orders/ord-8841?again=ord-8841', { auth: { mode: 'bearer', bearer: { token: 'abc123def' } } }),
      request('pay', 'POST', '/payments', { body: json('{\n  "order": "ord-8841"\n}') })
    );
    expect(summary(collection)).toEqual([
      ['login', 'create', 'res.body.access_token', 'accessToken', false, ['header']],
      ['create', 'read', 'res.body.id', 'orderId', false, ['url', 'query']],
      ['login', 'read', 'res.body.access_token', 'accessToken', false, ['auth']],
      ['create', 'pay', 'res.body.id', 'orderId', false, ['body']]
    ]);
    const { requests, values } = accept(collection);
    expect(requests.read.url).toBe('http://localhost:3000/orders/{{orderId}}?again={{orderId}}');
    expect(requests.read.auth.bearer.token).toBe('{{accessToken}}');
    expect(requests.create.headers[0].value).toBe('Bearer {{accessToken}}');
    expect(requests.pay.body.json).toBe('{\n  "order": "{{orderId}}"\n}');
    expect(requests.create.vars.res).toEqual([expect.objectContaining({ name: 'orderId', value: 'res.body.id', enabled: true })]);
    expect(values).toEqual({ accessToken: 'abc123def', orderId: 'ord-8841' });
  });

  test('takes the value from the request that made it, not from one that reads or repeats it', () => {
    const answer = { id: 'ord-8841' };
    const collection = collectionOf(
      request('list', 'GET', '/orders', { response: [answer] }),
      request('update', 'PUT', '/orders/ord-8841', { response: answer }),
      request('create', 'POST', '/orders', { response: answer })
    );
    expect(summary(collection)).toEqual([['create', 'update', 'res.body.id', 'orderId', false, ['url']]]);
  });

  test('a common value counts only when the name matches too, and as doubtful', () => {
    const collection = collectionOf(
      request('create', 'POST', '/orders', { response: { id: 7, total: 12 } }),
      request('read', 'GET', '/orders/7'),
      request('lines', 'GET', '/lines/7'),
      request('pay', 'POST', '/payments', { body: json('{ "orderId": 3, "total": 12 }') })
    );
    expect(summary(collection)).toEqual([
      ['create', 'read', 'res.body.id', 'orderId', true, ['url']],
      ['create', 'pay', 'res.body.id', 'orderId', true, ['body']]
    ]);
    expect(accept(collection).requests.pay.body.json).toBe('{ "orderId": {{orderId}}, "total": 12 }');
  });

  test('gives a value to a variable nothing gives, with its name, and to an empty path parameter', () => {
    const collection = collectionOf(
      request('create', 'POST', '/orders', { response: { data: { id: 7 } } }),
      request('read', 'GET', '/orders/{{order_id}}'),
      request('remove', 'DELETE', '/orders/:id', { params: [{ name: 'id', value: '', type: 'path', enabled: true }] })
    );
    expect(summary(collection)).toEqual([
      ['create', 'read', 'res.body.data.id', 'order_id', true, []],
      ['create', 'remove', 'res.body.data.id', 'order_id', true, ['param']]
    ]);
    const { requests } = accept(collection);
    expect(requests.read).toBeUndefined();
    expect(requests.remove.params[0].value).toBe('{{order_id}}');
    expect(requests.create.vars.res).toHaveLength(1);
  });

  test('uses the saved examples, without giving their values as if they were real', () => {
    const create = { ...request('create', 'POST', '/orders'), examples: [{ response: { status: '201', body: { type: 'json', content: '{"id":"ord-8841"}' } } }] };
    const collection = collectionOf(create, request('read', 'GET', '/orders/ord-8841'));
    expect(summary(collection)).toEqual([['create', 'read', 'res.body.id', 'orderId', false, ['url']]]);
    expect(accept(collection).values).toEqual({});
  });

  test('reuses the variable that carries it already, and never takes the name of another one', () => {
    const vars = [{ name: 'lastOrder', value: 'res.body.id', enabled: true }];
    const answer = { response: { id: 'ord-8841' } };
    const read = request('read', 'GET', '/orders/ord-8841');
    const reused = collectionOf(request('create', 'POST', '/orders', { ...answer, vars }), read);
    expect(summary(reused)[0][3]).toBe('lastOrder');
    expect(accept(reused).requests.create).toBeUndefined();
    const taken = collectionOf(request('create', 'POST', '/orders', answer), request('other', 'GET', '/x', { vars: [{ name: 'orderId', value: 'res.body.x', enabled: true }] }), read);
    expect(summary(taken)[0][3]).toBe('orderId2');
  });

  test('never closes a circle, and uses no answer of a request that failed', () => {
    const circle = collectionOf(
      request('a', 'POST', '/a', { response: { id: 'aaa-1111' }, body: json('{"b":"bbb-2222"}') }),
      request('b', 'POST', '/b', { response: { id: 'bbb-2222' }, body: json('{"a":"aaa-1111"}') })
    );
    expect(findConnections(circle)).toHaveLength(1);
    const failed = request('create', 'POST', '/orders', { response: { id: 'ord-8841' } });
    failed.response.status = 400;
    expect(findConnections(collectionOf(failed, request('read', 'GET', '/orders/ord-8841')))).toEqual([]);
  });

  test('leaves alone the host, variables, disabled fields and text that is not JSON', () => {
    const collection = collectionOf(
      request('create', 'POST', '/orders', { response: { id: 'ord-8841' } }),
      request('read', 'GET', 'https://ord-8841/orders/{{id}}', {
        headers: [{ name: 'X-Order', value: 'ord-8841', enabled: false }],
        body: { mode: 'text', text: 'ord-8841' }
      })
    );
    expect(findConnections(collection)).toEqual([]);
  });

  test('keeps the table of parameters equal to the address, with its descriptions', () => {
    const param = { uid: 'p', name: 'order', value: 'ord-8841', description: 'which one', type: 'query', enabled: true };
    const collection = collectionOf(
      request('create', 'POST', '/orders', { response: { id: 'ord-8841' } }),
      request('find', 'GET', '/lines?order=ord-8841', { params: [param] })
    );
    expect(accept(collection).requests.find).toMatchObject({ url: '/lines?order={{orderId}}', params: [{ ...param, value: '{{orderId}}' }] });
  });

  test('leaves a value that has changed since the connection was found', () => {
    const create = request('create', 'POST', '/orders', { response: { id: 'ord-8841' } });
    const found = findConnections(collectionOf(create, request('read', 'GET', '/orders/ord-8841')));
    expect(changesToConnect(collectionOf(create, request('read', 'GET', '/orders/other-99')), found).requests.read.url).toBe('/orders/other-99');
  });
});
