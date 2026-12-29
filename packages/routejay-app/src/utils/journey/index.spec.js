import { readJourney, giverOf, stepsBefore, stepsAfter, stepsToSend, stepsToRenew, runOrderOf, outcomeOf, originsOf, threadOf, mapOf } from './index';

const request = (uid, { url = '', method = 'GET', res = [], req = [], ...rest } = {}) => ({
  uid,
  name: uid,
  type: 'http-request',
  request: {
    url,
    method,
    headers: [],
    params: [],
    body: { mode: 'none' },
    auth: { mode: 'inherit' },
    vars: { req, res: res.map((name) => ({ name, value: `res.body.${name}`, enabled: true })) },
    ...rest
  }
});
const folder = (uid, items, root) => ({ uid, name: uid, type: 'folder', items, root });

const shop = (extra = {}) => ({
  uid: 'shop',
  root: { request: { auth: { mode: 'bearer', bearer: { token: '{{token}}' } } } },
  environments: [{ uid: 'local', name: 'Local', variables: [{ name: 'baseUrl', value: 'http://localhost', enabled: true }] }],
  activeEnvironmentUid: 'local',
  items: [
    request('login', { method: 'POST', url: '{{baseUrl}}/login', res: ['token'], auth: { mode: 'none' } }),
    request('products', { url: '{{baseUrl}}/products', res: ['productId'] }),
    request('create', { method: 'POST', url: '{{baseUrl}}/orders', res: ['orderId'], body: { mode: 'json', json: '{"productId": {{productId}}}', xml: '<a>{{unused}}</a>' } }),
    request('get', { url: '{{baseUrl}}/orders/{{orderId}}' }),
    request('coupon', { url: '{{baseUrl}}/coupons/{{couponCode}}' })
  ],
  ...extra
});

const names = (collection, uid) => readJourney(collection).nodes.get(uid);

describe('the order of a run', () => {
  const orderOf = (collection, uids) => runOrderOf(readJourney(collection), uids);

  test('puts each request after the ones that give it a value, and says what was wrong', () => {
    const { order, fixed } = orderOf(shop(), ['get', 'coupon', 'create', 'login', 'products']);
    expect(order).toEqual(['login', 'products', 'create', 'get', 'coupon']);
    expect(fixed).toEqual(expect.arrayContaining([{ uid: 'get', giver: 'create', name: 'orderId' }, { uid: 'create', giver: 'products', name: 'productId' }]));
  });

  test('leaves a good order as it is', () => {
    const uids = ['login', 'coupon', 'products', 'create', 'get'];
    expect(orderOf(shop(), uids)).toEqual({ order: uids, fixed: [] });
  });

  test('does not ask for a request that is not in the run', () => {
    expect(orderOf(shop(), ['get', 'products'])).toEqual({ order: ['get', 'products'], fixed: [] });
  });

  test('one that gives the value before is enough, though another gives it later', () => {
    const collection = shop({ items: [...shop().items, request('refresh', { method: 'POST', url: '{{baseUrl}}/refresh', res: ['token'], auth: { mode: 'none' } })] });
    expect(orderOf(collection, ['refresh', 'products', 'login']).fixed).toEqual([]);
  });

  test('a circle has nothing to put right', () => {
    const circle = shop({ root: {}, items: [request('a', { url: '/{{y}}', res: ['x'] }), request('b', { url: '/{{x}}', res: ['y'] })] });
    expect(orderOf(circle, ['a', 'b'])).toEqual({ order: ['a', 'b'], fixed: [] });
    expect(orderOf(circle, ['b', 'a'])).toEqual({ order: ['b', 'a'], fixed: [] });
  });

  test('a circle does not stop the rest from being sorted, and sorting twice changes nothing', () => {
    const collection = shop({ root: {}, items: [
      request('a', { url: '/{{y}}', res: ['x'] }),
      request('b', { url: '/{{x}}', res: ['y'] }),
      request('last', { url: '/{{z}}/{{y}}' }),
      request('first', { res: ['z'] })
    ] });
    const { order, fixed } = orderOf(collection, ['last', 'a', 'b', 'first']);
    expect(fixed).toContainEqual({ uid: 'last', giver: 'first', name: 'z' });
    expect(order.indexOf('first')).toBeLessThan(order.indexOf('last'));
    expect(orderOf(collection, order)).toEqual({ order, fixed: [] });
  });
});

describe('what a request uses and gives', () => {
  test('reads the address, the body that is sent and the inherited authentication', () => {
    expect(names(shop(), 'create').uses.sort()).toEqual(['baseUrl', 'productId', 'token']);
    expect(names(shop(), 'login').uses).toEqual(['baseUrl']);
  });

  test('reads scripts, and not what is commented out in them', () => {
    const collection = shop({ items: [request('a', { script: { req: 'const x = bru.getVar("seed");', res: '// bru.setVar("old", 1)\nbru.setVar("fresh", res.body.id);\nbru.setEnvVar(\'kept\', 1);' } })] });
    expect(names(collection, 'a').uses).toEqual(expect.arrayContaining(['seed']));
    expect(names(collection, 'a').gives).toEqual(['fresh', 'kept']);
  });

  test('an address inside a script is not taken for a comment', () => {
    const collection = shop({ items: [request('a', { script: { res: 'const u = "https://x.test"; bru.setVar("next", u);' } })] });
    expect(names(collection, 'a').gives).toEqual(['next']);
  });

  test('leaves out rows that are off, dynamic, process and prompt variables, and those of the request itself', () => {
    const collection = shop({
      root: {},
      items: [request('a', {
        url: '{{$guid}}/{{process.env.KEY}}/{{?code}}/{{own}}',
        req: [{ name: 'own', value: '1', enabled: true }],
        headers: [{ name: 'X', value: '{{off}}', enabled: false }, { name: 'Y', value: '{{on}}', enabled: true }]
      })]
    });
    expect(names(collection, 'a').uses).toEqual(['on']);
  });

  test('the edits that are not saved yet count', () => {
    const edited = request('a', { url: 'x' });
    edited.draft = { request: { ...edited.request, url: '{{edited}}' } };
    expect(names(shop({ root: {}, items: [edited] }), 'a').uses).toEqual(['edited']);
  });

  test('a folder passes its headers and its authentication down', () => {
    const inside = folder('admin', [request('a')], { request: { headers: [{ name: 'T', value: '{{tenant}}', enabled: true }], auth: { mode: 'bearer', bearer: { token: '{{adminToken}}' } } } });
    expect(names(shop({ items: [inside] }), 'a').uses.sort()).toEqual(['adminToken', 'tenant']);
  });
});

describe('the order of the steps', () => {
  test('goes back to the first request that has to be sent', () => {
    expect(stepsBefore(readJourney(shop()), 'get')).toEqual(['login', 'products', 'create']);
  });

  test('says who goes on with the answer', () => {
    expect(stepsAfter(readJourney(shop()), 'create')).toEqual([{ to: 'get', names: ['orderId'] }]);
    expect(stepsAfter(readJourney(shop()), 'get')).toEqual([]);
  });

  test('sends only the steps whose value is not there yet, or all of them to start again', () => {
    expect(stepsToSend(shop(), 'get')).toEqual(['login', 'products', 'create', 'get']);
    expect(stepsToSend(shop({ runtimeVariables: { token: 'x', productId: 7 } }), 'get')).toEqual(['create', 'get']);
    expect(stepsToSend(shop({ runtimeVariables: { token: 'x', orderId: 7 } }), 'get')).toEqual(['get']);
    expect(stepsToSend(shop({ runtimeVariables: { token: 'x', orderId: 7 } }), 'get', { all: true })).toEqual(['login', 'products', 'create', 'get']);
  });

  test('two requests that need each other do not go round for ever', () => {
    const collection = shop({ root: {}, items: [request('a', { url: '{{b}}', res: ['a'] }), request('b', { url: '{{a}}', res: ['b'] })] });
    expect(stepsBefore(readJourney(collection), 'a')).toEqual(['b']);
    expect(mapOf(collection).columns.flat()).toHaveLength(2);
  });

  test('a request that renews its own variable is not its own step', () => {
    const collection = shop({ root: {}, items: [request('refresh', { url: '{{token}}', res: ['token'] })] });
    expect(stepsBefore(readJourney(collection), 'refresh')).toEqual([]);
  });

  test('of two that give the same, the one of the same folder', () => {
    const collection = shop({ root: {}, items: [request('far', { res: ['id'] }), folder('f', [request('near', { res: ['id'] }), request('user', { url: '{{id}}' })])] });
    expect(giverOf(readJourney(collection), 'id', 'user')).toBe('near');
  });
});

describe('the steps that renew the credentials', () => {
  test('send the login again although there is a token, and then the request', () => {
    const collection = shop({ runtimeVariables: { token: 'expired', orderId: 1 } });
    expect(stepsToSend(collection, 'get')).toEqual(['get']);
    expect(stepsToRenew(collection, 'get')).toEqual(['login', 'get']);
  });

  test('are none when the credentials come from the environment, or the request sends none', () => {
    const collection = shop();
    collection.root = { request: { auth: { mode: 'bearer', bearer: { token: '{{apiKey}}' } } } };
    expect(stepsToRenew(collection, 'get')).toEqual([]);
    expect(stepsToRenew(shop(), 'login')).toEqual([]);
  });

  test('read a credential in a header, of the request or inherited, and not the other headers', () => {
    const headers = (name, value) => [{ name, value, enabled: true }];
    const collection = shop({
      root: { request: { headers: headers('X-Auth-Token', '{{token}}') } },
      items: [
        request('login', { res: ['token'] }),
        request('trace', { res: ['traceId', 'cookie'] }),
        request('inherits', { headers: headers('X-Trace', '{{traceId}}') }),
        request('own', { headers: headers('Cookie', 'sid={{cookie}}') })
      ]
    });
    expect(stepsToRenew(collection, 'inherits')).toEqual(['login', 'inherits']);
    expect(stepsToRenew(collection, 'own')).toEqual(['login', 'trace', 'own']);
  });

  test('go back to the first of a chain, and a circle is cut', () => {
    const bearer = (token) => ({ mode: 'bearer', bearer: { token } });
    const collection = shop({
      runtimeVariables: { token: 'old', tenantToken: 'old' },
      items: [
        request('tenant', { res: ['tenantToken'], auth: bearer('{{token}}') }),
        request('login', { res: ['token'], auth: bearer('{{tenantToken}}') }),
        request('get', { auth: bearer('{{tenantToken}}') })
      ]
    });
    expect(stepsToRenew(collection, 'get')).toEqual(['login', 'tenant', 'get']);
  });
});

describe('the thread over a request', () => {
  test('names where each value comes from and what is missing', () => {
    expect(originsOf(shop(), 'get')).toEqual([
      { name: 'baseUrl', from: 'environment', holder: 'Local', hasValue: true },
      { name: 'orderId', from: 'answer', giver: 'create', hasValue: false },
      { name: 'token', from: 'answer', giver: 'login', hasValue: false }
    ]);
    expect(threadOf(shop(), 'coupon').missing).toEqual(['couponCode']);
  });

  test('a value that an answer already left is there', () => {
    const origins = originsOf(shop({ runtimeVariables: { orderId: 7 } }), 'get');
    expect(origins.find(({ name }) => name === 'orderId').hasValue).toBe(true);
  });

  test('a secret without a value is missing, and one with it is there', () => {
    const withSecret = (value) => shop({ environments: [{ uid: 'local', name: 'Local', variables: [{ name: 'couponCode', value, secret: true, enabled: true }] }] });
    const has = (collection) => originsOf(collection, 'coupon').find(({ name }) => name === 'couponCode').hasValue;
    expect(has(withSecret(''))).toBe(false);
    expect(has(withSecret('SPRING'))).toBe(true);
  });

  test('a value given only when sending, such as the token of OAuth2, is not called missing', () => {
    const collection = shop({ oauth2Credentials: [{ credentialsId: 'credentials', credentials: { access_token: 'x' } }], items: [request('me', { url: '{{$oauth2.credentials.access_token}}' })] });
    expect(threadOf(collection, 'me').missing).not.toContain('$oauth2.credentials.access_token');
  });

  test('a request that is gone has no thread', () => {
    expect(threadOf(shop(), 'nobody')).toBeNull();
    expect(threadOf(undefined, 'nobody')).toBeNull();
  });
});

describe('how the last send went', () => {
  test.each([
    [{}, { state: 'idle' }],
    [{ requestState: 'sending' }, { state: 'sending' }],
    [{ response: { status: 201 } }, { state: 'ok', status: 201 }],
    [{ response: { status: 500 } }, { state: 'failed', status: 500 }],
    [{ response: { error: 'ECONNREFUSED' } }, { state: 'failed', status: null }]
  ])('%j', (item, expected) => expect(outcomeOf(item)).toEqual(expected));
});

describe('the map of the collection', () => {
  test('puts each request after the ones it needs, and the loose ones apart', () => {
    const collection = shop();
    collection.items.push(request('ping', { auth: { mode: 'none' } }));
    const { columns, loose, links, total } = mapOf(collection);
    expect(columns.map((column) => column.map(({ uid }) => uid))).toEqual([['login'], ['products', 'coupon'], ['create'], ['get']]);
    expect(loose.map(({ uid }) => uid)).toEqual(['ping']);
    expect(links).toContainEqual({ from: 'products', to: 'create', names: ['productId'] });
    expect(total).toBe(6);
  });

  test('does not draw a link that a longer way implies', () => {
    const { links, shown } = mapOf(shop());
    expect(links).toContainEqual({ from: 'login', to: 'create', names: ['token'] });
    expect(shown.map(({ from, to }) => `${from} > ${to}`)).toEqual(['login > products', 'products > create', 'create > get', 'login > coupon']);
  });

  test('a collection of 3,000 requests is read in well under a second', () => {
    const items = Array.from({ length: 3000 }, (_, i) => request(`r${i}`, { url: `{{v${i - 1}}}/{{v0}}`, res: [`v${i}`] }));
    const started = performance.now();
    const map = mapOf(shop({ root: {}, items }));
    expect(map.columns).toHaveLength(3000);
    expect(map.shown).toHaveLength(2999);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
