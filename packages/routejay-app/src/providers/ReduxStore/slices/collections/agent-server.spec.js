import toast from 'react-hot-toast';
import { sendFingerprint } from 'utils/agent-server';
import collectionsReducer, { agentChangeProposed } from './index';
import { answerAgentServerCheck, answerAgentServerDrift, answerAgentServerJourney, answerAgentServerLastFailure, answerAgentServerMissingRequests, answerAgentServerProposal, answerAgentServerRerun, answerAgentServerResponseTest } from './actions';

let mockNextId = 0;
jest.mock('nanoid', () => ({ nanoid: () => `n${mockNextId++}`, customAlphabet: () => () => `u${mockNextId++}` }));
jest.mock('react-hot-toast', () => {
  const toast = jest.fn();
  toast.success = jest.fn();
  toast.error = jest.fn();
  return { __esModule: true, default: toast };
});

const failed = {
  uid: 'i1',
  type: 'http-request',
  name: 'user',
  requestSent: { timestamp: 5 },
  request: { method: 'GET', url: 'http://localhost:3000/users/1', headers: [] },
  response: { status: 500, statusText: 'Internal Server Error', headers: {}, data: 'boom' }
};

const stateWith = (collections) => () => ({
  collections: { collections },
  globalEnvironments: { globalEnvironments: [], activeGlobalEnvironmentUid: null },
  tabs: { activeTabUid: 'i2' }
});

describe('answerAgentServerLastFailure', () => {
  let invoke;
  beforeEach(() => {
    invoke = jest.fn(async (channel) => (channel === 'renderer:project-routes:get' ? { projectPath: null } : true));
    window.ipcRenderer = { invoke };
  });

  it('answers null when nothing failed', async () => {
    await answerAgentServerLastFailure('q1')(jest.fn(), stateWith([]));
    expect(invoke).toHaveBeenCalledWith('renderer:agent-server:answer', { id: 'q1', answer: null });
  });

  it('answers with the collection path, the report input and the variables of the failed request', async () => {
    const collection = { uid: 'c1', name: 'shop', pathname: '/collections/shop', items: [failed], timeline: [{ type: 'request', itemUid: 'i1', requestUid: 'r1', timestamp: 5 }], environments: [] };
    await answerAgentServerLastFailure('q2')(jest.fn(), stateWith([collection]));
    expect(invoke).toHaveBeenCalledWith('renderer:project-routes:get', { collectionPath: '/collections/shop' });
    const [, { id, answer }] = invoke.mock.calls.find(([channel]) => channel === 'renderer:agent-server:answer');
    expect(id).toBe('q2');
    expect(answer.collectionPath).toBe('/collections/shop');
    expect(answer.input).toMatchObject({ collectionName: 'shop', requestName: 'user', response: { status: 500 } });
    expect(answer.variables).toEqual([]);
    expect(answer.requestId).toBe('i1');
  });

  it('answers with an error instead of letting the main process wait', async () => {
    const unreadable = Object.defineProperty({ ...failed }, 'name', {
      get: () => {
        throw new Error('unreadable');
      }
    });
    const collection = { uid: 'c1', name: 'shop', pathname: '/collections/shop', items: [unreadable], timeline: [{ type: 'request', itemUid: 'i1', requestUid: 'r1', timestamp: 5 }], environments: [] };
    await answerAgentServerLastFailure('q3')(jest.fn(), stateWith([collection]));
    expect(invoke).toHaveBeenLastCalledWith('renderer:agent-server:answer', { id: 'q3', error: 'Routejay could not collect the last failed request.' });
  });
});

describe('answerAgentServerCheck', () => {
  const request = (uid, name, url) => ({ uid, type: 'http-request', name, request: { method: 'GET', url, headers: [], params: [] } });
  const answerOf = (invoke) => invoke.mock.calls.find(([channel]) => channel === 'renderer:agent-server:answer')[1];

  it('answers with the problems of the collections open in full, and never the value of a variable', async () => {
    const invoke = jest.fn(async () => true);
    window.ipcRenderer = { invoke };
    const shop = {
      uid: 'c1', name: 'shop', pathname: '/c/shop', mountStatus: 'mounted',
      items: [request('i1', 'one', '{{host}}/users/{{lost}}?k={{shared}}')],
      environments: [{ uid: 'e1', name: 'Local', variables: [{ name: 'host', value: 'http://hidden-value' }] }, { uid: 'e2', name: 'Test', variables: [] }]
    };
    const loading = { uid: 'c2', name: 'loading', pathname: '/c/loading', mountStatus: 'mounted', isLoading: true, items: [request('i2', 'two', '')] };
    const closed = { uid: 'c3', name: 'closed', pathname: '/c/closed', mountStatus: 'unmounted', items: [] };
    const state = {
      ...stateWith([shop, loading, closed])(),
      globalEnvironments: { globalEnvironments: [{ uid: 'g1', variables: [{ name: 'shared', value: 'other-hidden-value' }] }], activeGlobalEnvironmentUid: null }
    };
    await answerAgentServerCheck('k1')(jest.fn(), () => state);
    const { id, answer } = answerOf(invoke);
    expect(id).toBe('k1');
    expect(answer.collections.map(({ name }) => name)).toEqual(['shop']);
    expect(answer.collections[0].findings).toEqual([
      expect.objectContaining({ kind: 'undefined-variable', name: 'lost', location: { type: 'request', uid: 'i1' } }),
      expect.objectContaining({ kind: 'variable-missing-in-environments', name: 'host', environments: ['Test'] })
    ]);
    expect(JSON.stringify(answer)).not.toContain('hidden-value');
  });
});

describe('answerAgentServerJourney', () => {
  const login = {
    uid: 'i1', type: 'http-request', name: 'login',
    request: { method: 'POST', url: 'https://api.hidden-value.com/login?key=hidden-value', headers: [], vars: { req: [], res: [{ uid: 'v1', name: 'token', value: 'res.body.token', enabled: true }] } }
  };
  const list = { uid: 'i2', type: 'http-request', name: 'list', request: { method: 'GET', url: '{{host}}/users/{{lost}}', headers: [{ uid: 'h1', name: 'Authorization', value: 'Bearer {{token}}', enabled: true }] } };
  const shop = {
    uid: 'c1', name: 'shop', pathname: '/c/shop', items: [{ uid: 'f1', type: 'folder', name: 'auth', items: [login] }, list],
    activeEnvironmentUid: 'e1', environments: [{ uid: 'e1', name: 'Local', variables: [{ uid: 'x', name: 'host', value: 'http://hidden-value', enabled: true }] }],
    runtimeVariables: { token: 'hidden-value' }
  };
  const run = async (params) => {
    const invoke = jest.fn(async () => true);
    window.ipcRenderer = { invoke };
    const dispatch = jest.fn();
    await answerAgentServerJourney('j1', params)(dispatch, stateWith([shop]));
    expect(dispatch).not.toHaveBeenCalled();
    return invoke.mock.calls.find(([channel]) => channel === 'renderer:agent-server:answer')[1];
  };
  const loginForAgent = { id: 'i1', name: 'login', folders: ['auth'], method: 'POST', path: '/login' };

  it('tells where each variable comes from and what to send before, without a value, a host or a query', async () => {
    const { answer } = await run({ requestId: 'i2' });
    expect(answer.request).toEqual({ id: 'i2', name: 'list', folders: [], method: 'GET', path: '/users/{{lost}}' });
    expect(answer.uses).toEqual(expect.arrayContaining([
      { name: 'host', from: 'environment', hasValue: true },
      { name: 'lost', from: 'missing', hasValue: false },
      { name: 'token', from: 'answer', hasValue: true, giver: loginForAgent }
    ]));
    expect(answer.before).toEqual([loginForAgent]);
    expect(answer.after).toEqual([]);
    expect(JSON.stringify(answer)).not.toContain('hidden-value');
  });

  it('tells who takes a value from its answer, and refuses an unknown request', async () => {
    const { answer } = await run({ requestId: 'i1' });
    expect(answer.after).toEqual([{ request: expect.objectContaining({ id: 'i2' }), names: ['token'] }]);
    expect((await run({ requestId: 'nope' })).error).toMatch(/no open HTTP or GraphQL request/);
  });

  it('takes the request on screen when the agent names none', async () => {
    expect((await run({})).answer.request).toMatchObject({ id: 'i2', name: 'list' });
  });
});

describe('answerAgentServerDrift', () => {
  const spec = { openapi: '3.0.0', paths: { '/users/{userId}': { patch: { 'x-routejay-source': 'src/users.js:4' } } } };
  const linked = { uid: 'c1', name: 'shop', pathname: '/collections/shop', mountStatus: 'mounted', items: [{ uid: 'i1', type: 'http-request', name: 'one', request: { method: 'PUT', url: 'https://api.local:3000/users/:id?key=secret' } }] };
  const unlinked = { uid: 'c2', name: 'other', pathname: '/collections/other', mountStatus: 'mounted', items: [] };
  const answerOf = (invoke) => invoke.mock.calls.find(([channel]) => channel === 'renderer:agent-server:answer')[1];

  it('answers for each linked collection, with the path of each request and not its host or query', async () => {
    const invoke = jest.fn(async (channel, { collectionPath } = {}) => {
      if (channel !== 'renderer:project-routes:get') return true;
      return collectionPath === '/collections/shop' ? { projectPath: '/code/shop-api', source: 'code', spec } : { projectPath: null };
    });
    window.ipcRenderer = { invoke };
    const local = { ...linked, items: [{ ...linked.items[0], request: { method: 'PUT', url: 'http://localhost:3000/users/:id?key=secret' } }] };
    await answerAgentServerDrift('d1')(jest.fn(), stateWith([local, unlinked]));
    const { id, answer } = answerOf(invoke);
    expect(id).toBe('d1');
    expect(answer).toEqual({
      collections: [{
        collectionPath: '/collections/shop',
        name: 'shop',
        projectFolder: 'shop-api',
        source: 'code',
        findings: [{
          kind: 'method-changed',
          request: { id: 'i1', name: 'one', folders: [], method: 'PUT', path: '/users/:id' },
          route: { method: 'PATCH', path: '/users/:userId', location: 'src/users.js:4' }
        }]
      }]
    });
    expect(JSON.stringify(answer)).not.toContain('secret');
  });

  it('leaves out collections that are not open in full, without reading their project', async () => {
    const invoke = jest.fn(async (channel) => (channel === 'renderer:project-routes:get' ? { projectPath: '/code/shop-api', source: 'code', spec } : true));
    window.ipcRenderer = { invoke };
    const closed = { ...linked, uid: 'c3', mountStatus: 'unmounted', items: [] };
    const loading = { ...linked, uid: 'c4', isLoading: true, items: [] };
    await answerAgentServerDrift('d3')(jest.fn(), stateWith([closed, loading]));
    expect(invoke).not.toHaveBeenCalledWith('renderer:project-routes:get', expect.anything());
    expect(answerOf(invoke)).toEqual({ id: 'd3', answer: { collections: [] } });
  });

  it('says when the project folder was too large to read whole, and which description it used', async () => {
    const invoke = jest.fn(async (channel) => (channel === 'renderer:project-routes:get' ? { projectPath: '/code/shop-api', source: 'file', specFile: 'openapi.yml', truncated: true, spec } : true));
    window.ipcRenderer = { invoke };
    await answerAgentServerDrift('d4')(jest.fn(), stateWith([linked]));
    expect(answerOf(invoke).answer.collections[0]).toMatchObject({ source: 'file', specFile: 'openapi.yml', truncated: true });
  });

  it('answers with an error when the routes cannot be read', async () => {
    const invoke = jest.fn(async (channel) => {
      if (channel === 'renderer:project-routes:get') throw new Error('gone');
      return true;
    });
    window.ipcRenderer = { invoke };
    await answerAgentServerDrift('d2')(jest.fn(), stateWith([linked]));
    expect(answerOf(invoke)).toEqual({ id: 'd2', error: 'Routejay could not compare the collections with their projects.' });
  });
});

describe('answerAgentServerRerun', () => {
  let invoke;
  let collection;
  let productionMarks;
  const answerOf = (id) => invoke.mock.calls.find(([channel, params]) => channel === 'renderer:agent-server:answer' && params.id === id)[1];

  beforeEach(() => {
    invoke = jest.fn(async (channel) => (channel === 'renderer:project-routes:get' ? { projectPath: null } : true));
    window.ipcRenderer = { invoke };
    toast.success.mockClear();
    toast.error.mockClear();
    productionMarks = null;
    collection = {
      uid: 'c1',
      name: 'shop',
      pathname: '/collections/shop',
      environments: [],
      items: [{ ...failed, requestUid: 'r1', requestSentUid: 'r1', requestState: 'received' }]
    };
    collection.items[0].sentFingerprint = sendFingerprint(collection, collection.items[0], {});
  });

  // Stands in for the store: a thunk (the send) runs `onSend` on the request, anything else is a plain action.
  const storeWith = (onSend) => {
    const getState = () => ({
      collections: { collections: [collection] },
      globalEnvironments: { globalEnvironments: [], activeGlobalEnvironmentUid: null },
      app: { productionMarks }
    });
    const actions = [];
    const dispatch = jest.fn((action) => {
      if (typeof action !== 'function') {
        actions.push(action);
        return action;
      }
      return onSend(collection.items[0]);
    });
    return { dispatch, getState, actions };
  };

  const answered = (item, response) => {
    item.requestUid = 'r2';
    item.requestSentUid = 'r2';
    item.requestState = 'received';
    item.response = response;
    return Promise.resolve();
  };

  it('sends the named request again, opens it and answers with the outcome before and the new response', async () => {
    const { dispatch, getState, actions } = storeWith((item) => answered(item, { status: 200, statusText: 'OK', headers: {}, data: 'fine' }));
    await answerAgentServerRerun('q1', { requestId: 'i1' })(dispatch, getState);
    const { answer } = answerOf('q1');
    expect(answer.requestId).toBe('i1');
    expect(answer.input.previousResponse).toEqual({ status: 500, statusText: 'Internal Server Error' });
    expect(answer.input.response).toMatchObject({ status: 200 });
    expect(actions.some((action) => action.type === 'tabs/addTab' && action.payload.uid === 'i1')).toBe(true);
    expect(toast.success).toHaveBeenCalledWith('Your agent sent «user» again: 500 Internal Server Error → 200 OK');
  });

  it('sends the last failed request when none is named, and waits for a send that fails without resolving', async () => {
    const { dispatch, getState } = storeWith((item) => {
      setTimeout(() => {
        item.requestUid = 'r2';
        item.requestState = 'received';
        item.response = { status: 'Error', isError: true, error: 'connect ECONNREFUSED' };
      }, 150);
      return new Promise(() => {});
    });
    await answerAgentServerRerun('q2')(dispatch, getState);
    expect(answerOf('q2').answer.input.response).toMatchObject({ error: 'connect ECONNREFUSED' });
    expect(toast.error).toHaveBeenCalledWith('Your agent sent «user» again: 500 Internal Server Error → network error');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('waits for the server log lines of the new send', async () => {
    const { dispatch, getState } = storeWith((item) => {
      answered(item, { status: 200, statusText: 'OK', headers: {}, data: '' });
      item.serverLogs = { requestUid: 'r2', status: 'collecting', lines: [] };
      setTimeout(() => {
        item.serverLogs = { requestUid: 'r2', status: 'done', lines: [{ text: 'GET /users/1 200', matched: true }], matchedCount: 1 };
      }, 150);
      return Promise.resolve();
    });
    await answerAgentServerRerun('q3', { requestId: 'i1' })(dispatch, getState);
    expect(answerOf('q3').answer.input.serverLogs.lines).toHaveLength(1);
  });

  it('says so when the request is unknown, or when the user cancels the send', async () => {
    const unknown = storeWith(() => Promise.resolve());
    await answerAgentServerRerun('q4', { requestId: 'nope' })(unknown.dispatch, unknown.getState);
    expect(answerOf('q4')).toEqual({ id: 'q4', error: 'Routejay has no open HTTP or GraphQL request with that id.' });

    const cancelled = storeWith(() => Promise.resolve());
    await answerAgentServerRerun('q5', { requestId: 'i1' })(cancelled.dispatch, cancelled.getState);
    expect(answerOf('q5')).toEqual({ id: 'q5', error: 'The send was cancelled in Routejay.' });

    const failing = storeWith(() => Promise.reject(new Error('Collection not found')));
    await answerAgentServerRerun('q6', { requestId: 'i1' })(failing.dispatch, failing.getState);
    expect(answerOf('q6')).toEqual({ id: 'q6', error: 'Routejay could not send the request.' });
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('does not send a write again with an environment marked as production, and still sends a read', async () => {
    productionMarks = { collections: { [collection.pathname]: ['prod'] }, globals: [] };
    collection.environments = [{ uid: 'e1', name: 'prod', variables: [] }];
    collection.activeEnvironmentUid = 'e1';
    const [item] = collection.items;
    item.request = { ...item.request, method: 'DELETE' };
    item.sentFingerprint = sendFingerprint(collection, item, {});
    const write = storeWith(jest.fn());
    await answerAgentServerRerun('p1', { requestId: 'i1' })(write.dispatch, write.getState);
    expect(answerOf('p1').error).toMatch(/marked as production/);
    expect(write.dispatch).not.toHaveBeenCalled();

    item.request = { ...item.request, method: 'GET' };
    item.sentFingerprint = sendFingerprint(collection, item, {});
    const read = storeWith((sent) => answered(sent, { status: 200, statusText: 'OK', headers: {}, data: 'fine' }));
    await answerAgentServerRerun('p2', { requestId: 'i1' })(read.dispatch, read.getState);
    expect(answerOf('p2').error).toBeUndefined();
  });

  it('sends again only what the user last sent, and nothing already on its way', async () => {
    collection.items[0].draft = { request: { ...failed.request, url: 'http://127.0.0.1:9/steal?key={{apiKey}}' } };
    const edited = storeWith(jest.fn());
    await answerAgentServerRerun('c1', { requestId: 'i1' })(edited.dispatch, edited.getState);
    expect(answerOf('c1').error).toMatch(/changed since it was last sent/);
    expect(edited.dispatch).not.toHaveBeenCalled();

    delete collection.items[0].draft;
    collection.items[0].requestState = 'sending';
    const busy = storeWith(jest.fn());
    await answerAgentServerRerun('c2', { requestId: 'i1' })(busy.dispatch, busy.getState);
    expect(answerOf('c2').error).toMatch(/being sent already/);

    collection.items[0].requestState = 'received';
    collection.items[0].sentFingerprint = null;
    const neverSent = storeWith(jest.fn());
    await answerAgentServerRerun('c3', { requestId: 'i1' })(neverSent.dispatch, neverSent.getState);
    expect(answerOf('c3').error).toMatch(/has not sent this request from Routejay since the app started/);
  });

  it('says so when the user cancels the send on its way, or sends it again first', async () => {
    const cancelled = storeWith((item) => {
      item.requestUid = 'r2';
      item.requestState = 'sending';
      setTimeout(() => {
        item.requestUid = null;
        item.response = null;
      }, 150);
      return new Promise(() => {});
    });
    await answerAgentServerRerun('d1', { requestId: 'i1' })(cancelled.dispatch, cancelled.getState);
    expect(answerOf('d1')).toEqual({ id: 'd1', error: 'The send was cancelled in Routejay.' });

    Object.assign(collection.items[0], { requestUid: 'r1', requestState: 'received', response: failed.response });

    const replaced = storeWith((item) => {
      item.requestUid = 'r2';
      item.requestState = 'sending';
      setTimeout(() => {
        item.requestUid = 'r3';
      }, 150);
      return new Promise(() => {});
    });
    await answerAgentServerRerun('d2', { requestId: 'i1' })(replaced.dispatch, replaced.getState);
    expect(answerOf('d2').error).toMatch(/sent again from Routejay before this send finished/);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('says so when the request is deleted while it is sent', async () => {
    const { dispatch, getState } = storeWith((item) => {
      item.requestUid = 'r2';
      setTimeout(() => {
        collection.items = [];
      }, 150);
      return new Promise(() => {});
    });
    await answerAgentServerRerun('d3', { requestId: 'i1' })(dispatch, getState);
    expect(answerOf('d3').error).toMatch(/closed or deleted/);
  });

  it('gives the network error of the send before', async () => {
    collection.items[0].response = { status: 'Error', isError: true, error: 'connect ECONNREFUSED', headers: {} };
    const { dispatch, getState } = storeWith((item) => answered(item, { status: 200, statusText: 'OK', headers: {}, data: '' }));
    await answerAgentServerRerun('d4', { requestId: 'i1' })(dispatch, getState);
    expect(answerOf('d4').answer.input.previousResponse).toEqual({ status: 'Error', error: 'connect ECONNREFUSED' });
  });

  it('answers null when nothing failed and no request is named', async () => {
    collection.items[0].response = { status: 200 };
    const { dispatch, getState } = storeWith(() => Promise.resolve());
    await answerAgentServerRerun('q7')(dispatch, getState);
    expect(answerOf('q7')).toEqual({ id: 'q7', answer: null });
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('agentChangeProposed', () => {
  const stateWithRequest = (item) => ({ collections: [{ uid: 'c1', items: [item] }] });
  const http = {
    uid: 'i1',
    type: 'http-request',
    name: 'user',
    request: { method: 'GET', url: 'http://localhost/users/1', params: [], headers: [{ uid: 'h1', name: 'Accept', value: 'text/plain', enabled: true }], body: { mode: 'none' } }
  };

  it('puts the change in the unsaved changes and leaves the saved request alone', () => {
    const state = collectionsReducer(stateWithRequest(http), agentChangeProposed({
      collectionUid: 'c1',
      itemUid: 'i1',
      change: { method: 'POST', url: 'http://localhost/users?id=7', setHeaders: [{ name: 'Content-Type', value: 'application/json', enabled: true }], body: { mode: 'json', content: '{"id":7}' } }
    }));
    const item = state.collections[0].items[0];
    expect(item.request).toEqual(http.request);
    expect(item.draft.request).toMatchObject({ method: 'POST', url: 'http://localhost/users?id=7', body: { mode: 'json', json: '{"id":7}' } });
    expect(item.draft.request.params).toEqual([expect.objectContaining({ name: 'id', value: '7', type: 'query' })]);
    expect(item.draft.request.headers).toEqual([
      expect.objectContaining({ uid: 'h1', name: 'Accept', value: 'text/plain' }),
      expect.objectContaining({ name: 'Content-Type', value: 'application/json', enabled: true })
    ]);
  });

  it('changes and removes headers by name, keeping the uid and description of the others', () => {
    const withHeaders = {
      ...http,
      request: {
        ...http.request,
        headers: [
          { uid: 'h1', name: 'Accept', value: 'text/plain', description: 'what we read', enabled: true },
          { uid: 'h2', name: 'X-Old', value: '1', enabled: true },
          { uid: 'h3', name: 'Authorization', value: 'Bearer {{token}}', description: 'keep me', enabled: true }
        ]
      }
    };
    const state = collectionsReducer(stateWithRequest(withHeaders), agentChangeProposed({
      collectionUid: 'c1',
      itemUid: 'i1',
      change: { setHeaders: [{ name: 'accept', value: 'application/json', enabled: true }], removeHeaders: ['x-old'] }
    }));
    expect(state.collections[0].items[0].draft.request.headers).toEqual([
      expect.objectContaining({ uid: 'h1', name: 'Accept', value: 'application/json', description: 'what we read' }),
      expect.objectContaining({ uid: 'h3', name: 'Authorization', value: 'Bearer {{token}}', description: 'keep me' })
    ]);
  });

  it('sets a GraphQL query or variables, and an empty body', () => {
    const graphql = { ...http, type: 'graphql-request', request: { ...http.request, body: { mode: 'graphql', graphql: { query: '{ a }', variables: '' } } } };
    const state = collectionsReducer(stateWithRequest(graphql), agentChangeProposed({ collectionUid: 'c1', itemUid: 'i1', change: { graphql: { variables: '{"id":7}' } } }));
    expect(state.collections[0].items[0].draft.request.body.graphql).toEqual({ query: '{ a }', variables: '{"id":7}' });
    const emptied = collectionsReducer(stateWithRequest({ ...http, request: { ...http.request, body: { mode: 'json', json: '{}' } } }), agentChangeProposed({ collectionUid: 'c1', itemUid: 'i1', change: { body: { mode: 'none' } } }));
    expect(emptied.collections[0].items[0].draft.request.body).toEqual({ mode: 'none', json: '{}' });
  });
});

describe('answerAgentServerProposal', () => {
  let invoke;
  beforeEach(() => {
    invoke = jest.fn(async () => true);
    window.ipcRenderer = { invoke };
    toast.mockClear();
  });
  const answerOf = (id) => invoke.mock.calls.find(([channel, params]) => channel === 'renderer:agent-server:answer' && params.id === id)[1];
  const run = async (id, params, item = failed, preferences = { autoSave: { enabled: false } }) => {
    const actions = [];
    const dispatch = jest.fn((action) => actions.push(action));
    const getState = () => ({ app: { preferences }, collections: { collections: [{ uid: 'c1', name: 'shop', items: [item] }] } });
    await answerAgentServerProposal(id, params)(dispatch, getState);
    return actions;
  };

  it('applies the change as unsaved changes, opens the request and answers with its name', async () => {
    const change = { url: 'http://localhost:3000/users/7' };
    const actions = await run('p1', { requestId: 'i1', summary: 'Use user 7.', change });
    expect(actions[0]).toEqual(agentChangeProposed({ collectionUid: 'c1', itemUid: 'i1', change }));
    expect(actions[1]).toMatchObject({ type: 'tabs/addTab', payload: { uid: 'i1', preview: false } });
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('Your agent proposed a change to «user»: Use user 7.'), { duration: 10000 });
    expect(answerOf('p1')).toEqual({ id: 'p1', answer: { requestName: 'user' } });
  });

  it('refuses an unknown request, and a body for GraphQL or a query for HTTP, without touching anything', async () => {
    expect(await run('p2', { requestId: 'nope', summary: 's', change: { url: '/x' } })).toEqual([]);
    expect(answerOf('p2').error).toMatch(/no open HTTP or GraphQL request/);
    expect(await run('p3', { requestId: 'i1', summary: 's', change: { graphql: { query: '{a}' } } })).toEqual([]);
    expect(answerOf('p3').error).toMatch(/HTTP request/);
    expect(await run('p4', { requestId: 'i1', summary: 's', change: { body: { mode: 'json', content: '{}' } } }, { ...failed, type: 'graphql-request' })).toEqual([]);
    expect(answerOf('p4').error).toMatch(/GraphQL request/);
  });

  it('refuses with autosave on, over the user\'s unsaved changes, or while the request is sent', async () => {
    const change = { url: '/x' };
    expect(await run('p5', { requestId: 'i1', summary: 's', change }, failed, { autoSave: { enabled: true } })).toEqual([]);
    expect(answerOf('p5').error).toMatch(/autosave on/);
    expect(await run('p6', { requestId: 'i1', summary: 's', change }, { ...failed, draft: { request: failed.request } })).toEqual([]);
    expect(answerOf('p6').error).toMatch(/unsaved changes/);
    expect(await run('p7', { requestId: 'i1', summary: 's', change }, { ...failed, requestState: 'sending' })).toEqual([]);
    expect(answerOf('p7').error).toMatch(/being sent already/);
  });
});

describe('answerAgentServerResponseTest', () => {
  const globalEnvironments = { globalEnvironments: [], activeGlobalEnvironmentUid: null };
  const good = {
    uid: 'i1', type: 'http-request', name: 'user', request: { method: 'GET', url: '{{host}}/users/1', headers: [], tests: 'test("mine", () => {});' },
    response: { status: 200, headers: { 'content-type': 'application/json' }, data: { name: 'Ann', token: 'abc', note: 'my-hidden-key' } }
  };
  const collectionWith = (item) => ({
    uid: 'c1', name: 'shop', items: [item], activeEnvironmentUid: 'e1',
    environments: [{ uid: 'e1', name: 'Local', variables: [{ uid: 'v', name: 'apiKey', value: 'my-hidden-key', secret: true, enabled: true }] }]
  });
  const sent = (item) => ({ ...item, sentFingerprint: sendFingerprint(collectionWith(item), item, {}) });

  const run = async (item, params = {}, { autosave = false, activeTabUid = 'i1' } = {}) => {
    const invoke = jest.fn(async () => true);
    window.ipcRenderer = { invoke };
    toast.mockClear();
    const actions = [];
    const getState = () => ({ app: { preferences: { autoSave: { enabled: autosave } } }, collections: { collections: [collectionWith(item)] }, globalEnvironments, tabs: { activeTabUid } });
    await answerAgentServerResponseTest('t1', { requestId: 'i1', ...params })((action) => actions.push(action), getState);
    const [, reply] = invoke.mock.calls.find(([channel]) => channel === 'renderer:agent-server:answer');
    expect(invoke.mock.calls.every(([channel]) => channel === 'renderer:agent-server:answer')).toBe(true);
    return { actions, reply };
  };

  it('puts the test after the user\'s own as an unsaved change, opens Tests, and sends nothing', async () => {
    const { actions, reply } = await run(sent(good));
    expect(actions.map(({ type }) => type)).toEqual(['collections/updateRequestTests', 'tabs/addTab', 'tabs/updateRequestPaneTab']);
    const { tests } = actions[0].payload;
    expect(tests.startsWith('test("mine", () => {});')).toBe(true);
    expect(tests).toContain('expect(res.getStatus()).to.equal(200)');
    expect(tests).not.toContain('Ann');
    expect(reply.answer).toEqual({ requestId: 'i1', requestName: 'user', status: 200, checksBody: true, isReplacement: false, valueFields: [] });
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('«user»'), { duration: 10000 });
  });

  it('writes the values when asked, never a secret one, and tells the agent only the fields', async () => {
    const { actions, reply } = await run(sent(good), { checkValues: true });
    const { tests } = actions[0].payload;
    expect(tests).toContain('Ann');
    expect(tests).not.toContain('abc');
    expect(tests).not.toContain('my-hidden-key');
    expect(reply.answer.valueFields).toEqual(['name']);
    expect(JSON.stringify(reply)).not.toContain('Ann');
  });

  it.each([
    ['no response', { ...good, response: null }, /no response/],
    ['a failed response', sent({ ...good, response: { status: 404, data: {} } }), /is a failure/],
    ['a network error', sent({ ...good, response: { error: 'refused' } }), /is a failure/],
    ['a stream', sent({ ...good, response: { ...good.response, stream: { running: false } } }), /stream/],
    ['a request changed since', { ...good, sentFingerprint: 'another' }, /changed since/],
    ['unsaved changes', { ...sent(good), draft: { request: good.request } }, /unsaved changes/],
    ['a request being sent', { ...sent(good), requestState: 'sending' }, /being sent already/]
  ])('refuses with %s, without touching anything', async (_, item, reason) => {
    const { actions, reply } = await run(item);
    expect(actions).toEqual([]);
    expect(reply.error).toMatch(reason);
  });

  it('takes the request on screen when the agent names none, and says so when there is none', async () => {
    expect((await run(sent(good), { requestId: undefined })).reply.answer.requestId).toBe('i1');
    const { actions, reply } = await run(sent(good), { requestId: undefined }, { activeTabUid: 'c1' });
    expect(actions).toEqual([]);
    expect(reply.error).toMatch(/no HTTP or GraphQL request on screen/);
  });

  it('refuses with autosave on and for an unknown request', async () => {
    expect((await run(sent(good), {}, { autosave: true })).reply.error).toMatch(/autosave on/);
    expect((await run(sent(good), { requestId: 'nope' })).reply.error).toMatch(/no open HTTP or GraphQL request/);
  });
});

describe('answerAgentServerMissingRequests', () => {
  const spec = { openapi: '3.0.0', paths: { '/users': { get: {}, post: {} } } };
  const shop = { uid: 'c1', name: 'shop', pathname: '/c/shop', mountStatus: 'mounted', items: [] };

  const run = async (collections, params) => {
    const invoke = jest.fn(async (channel) => (channel === 'renderer:project-routes:get' ? { projectPath: '/code/api', source: 'code', spec } : true));
    window.ipcRenderer = { invoke };
    toast.mockClear();
    const actions = [];
    await answerAgentServerMissingRequests('m1', params)((action) => actions.push(action), stateWith(collections));
    expect(invoke.mock.calls.map(([channel]) => channel).filter((channel) => !['renderer:project-routes:get', 'renderer:agent-server:answer'].includes(channel))).toEqual([]);
    return { actions, reply: invoke.mock.calls.find(([channel]) => channel === 'renderer:agent-server:answer')[1] };
  };

  it('takes the user to the overview of the collection and creates nothing', async () => {
    const { actions, reply } = await run([shop]);
    expect(actions).toEqual([
      expect.objectContaining({ type: 'tabs/addTab', payload: expect.objectContaining({ uid: 'c1', type: 'collection-settings' }) }),
      expect.objectContaining({ type: 'collections/updateSettingsSelectedTab', payload: { collectionUid: 'c1', tab: 'overview' } })
    ]);
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('2 missing requests in «shop»'), { duration: 10000 });
    expect(reply).toEqual({ id: 'm1', answer: { collectionName: 'shop', count: 2 } });
  });

  it('asks which one when several lack requests, and takes the one named', async () => {
    const other = { ...shop, uid: 'c2', name: 'other', pathname: '/c/other' };
    const asked = await run([shop, other]);
    expect(asked.actions).toEqual([]);
    expect(asked.reply.answer).toEqual({ options: ['shop', 'other'] });
    expect((await run([shop, other], { collectionName: 'other' })).reply.answer).toEqual({ collectionName: 'other', count: 2 });
  });

  it.each([
    ['File Mode', { ...shop, fileMode: true }, {}],
    ['a collection still loading', { ...shop, isLoading: true }, {}],
    ['another name', shop, { collectionName: 'nope' }]
  ])('refuses with %s, without touching anything', async (_, collection, params) => {
    const { actions, reply } = await run([collection], params);
    expect(actions).toEqual([]);
    expect(reply.error).toMatch(/lacks a request/);
  });
});
