import reducer, { serverLogsStarted, serverLogsCollected } from './index';

const stateWithRequest = () => ({
  collections: [{ uid: 'c1', items: [{ uid: 'r1', type: 'http-request', name: 'users', request: {} }] }]
});

const itemOf = (state) => state.collections[0].items[0];

describe('server logs in the collections slice', () => {
  it('starts collecting for a send with a log source and keeps the lines that arrive for it', () => {
    let state = reducer(stateWithRequest(), serverLogsStarted({ collectionUid: 'c1', itemUid: 'r1', requestUid: 'q1', collecting: true }));
    expect(itemOf(state).serverLogs).toEqual({ requestUid: 'q1', status: 'collecting', lines: [] });

    state = reducer(state, serverLogsCollected({
      collectionUid: 'c1',
      itemUid: 'r1',
      requestUid: 'q1',
      result: { lines: [{ time: 1, text: 'GET /users' }], truncated: false, error: null, source: { type: 'docker', container: 'api' }, requestId: null, matchedCount: 0 }
    }));
    expect(itemOf(state).serverLogs).toMatchObject({ requestUid: 'q1', status: 'done', lines: [{ time: 1, text: 'GET /users' }], error: null });
  });

  it('drops lines that arrive for an earlier send', () => {
    let state = reducer(stateWithRequest(), serverLogsStarted({ collectionUid: 'c1', itemUid: 'r1', requestUid: 'q2', collecting: true }));
    state = reducer(state, serverLogsCollected({ collectionUid: 'c1', itemUid: 'r1', requestUid: 'q1', result: { lines: [{ text: 'old' }] } }));
    expect(itemOf(state).serverLogs).toEqual({ requestUid: 'q2', status: 'collecting', lines: [] });
  });

  it('clears the lines of an earlier send when a send has no log source', () => {
    let state = reducer(stateWithRequest(), serverLogsStarted({ collectionUid: 'c1', itemUid: 'r1', requestUid: 'q1', collecting: true }));
    state = reducer(state, serverLogsStarted({ collectionUid: 'c1', itemUid: 'r1', requestUid: 'q2', collecting: false }));
    expect(itemOf(state).serverLogs).toBeNull();
  });
});
