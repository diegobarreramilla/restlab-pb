import toast from 'react-hot-toast';
import { sendFingerprint } from 'utils/agent-server';
import { answerAgentServerLastFailure, answerAgentServerRerun } from './actions';

jest.mock('react-hot-toast', () => ({ __esModule: true, default: { success: jest.fn(), error: jest.fn() } }));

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
  globalEnvironments: { globalEnvironments: [], activeGlobalEnvironmentUid: null }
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
    expect(invoke).toHaveBeenLastCalledWith('renderer:agent-server:answer', { id: 'q3', error: 'RestLab could not collect the last failed request.' });
  });
});

describe('answerAgentServerRerun', () => {
  let invoke;
  let collection;
  const answerOf = (id) => invoke.mock.calls.find(([channel, params]) => channel === 'renderer:agent-server:answer' && params.id === id)[1];

  beforeEach(() => {
    invoke = jest.fn(async (channel) => (channel === 'renderer:project-routes:get' ? { projectPath: null } : true));
    window.ipcRenderer = { invoke };
    toast.success.mockClear();
    toast.error.mockClear();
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
      globalEnvironments: { globalEnvironments: [], activeGlobalEnvironmentUid: null }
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
    expect(answerOf('q4')).toEqual({ id: 'q4', error: 'RestLab has no open HTTP or GraphQL request with that id.' });

    const cancelled = storeWith(() => Promise.resolve());
    await answerAgentServerRerun('q5', { requestId: 'i1' })(cancelled.dispatch, cancelled.getState);
    expect(answerOf('q5')).toEqual({ id: 'q5', error: 'The send was cancelled in RestLab.' });

    const failing = storeWith(() => Promise.reject(new Error('Collection not found')));
    await answerAgentServerRerun('q6', { requestId: 'i1' })(failing.dispatch, failing.getState);
    expect(answerOf('q6')).toEqual({ id: 'q6', error: 'RestLab could not send the request.' });
    expect(toast.success).not.toHaveBeenCalled();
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
    expect(answerOf('c3').error).toMatch(/has not sent this request from RestLab since the app started/);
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
    expect(answerOf('d1')).toEqual({ id: 'd1', error: 'The send was cancelled in RestLab.' });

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
    expect(answerOf('d2').error).toMatch(/sent again from RestLab before this send finished/);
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
