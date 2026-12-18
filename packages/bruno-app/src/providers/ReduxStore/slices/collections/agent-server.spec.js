import { answerAgentServerLastFailure } from './actions';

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
