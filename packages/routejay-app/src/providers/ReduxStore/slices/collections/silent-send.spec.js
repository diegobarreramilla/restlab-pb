import { sendRequestSilently } from './actions';

let mockNextId = 0;
jest.mock('nanoid', () => ({ nanoid: () => `n${mockNextId++}`, customAlphabet: () => () => `u${mockNextId++}` }));

const item = { uid: 'i1', type: 'http-request', name: 'user', request: { method: 'GET', url: '{{host}}/user', headers: [], params: [] } };
const collection = {
  uid: 'c1',
  pathname: '/collections/shop',
  items: [item],
  activeEnvironmentUid: 'e1',
  environments: [{ uid: 'e1', name: 'local', variables: [{ name: 'host', value: 'http://localhost:3000', enabled: true }] }],
  runtimeVariables: { token: 'abc' }
};
const globalEnvironments = { globalEnvironments: [{ uid: 'g1', name: 'live', variables: [{ name: 'region', value: 'eu', enabled: true }] }], activeGlobalEnvironmentUid: 'g1' };

describe('sendRequestSilently', () => {
  it('sends with the active environments, names the global one so production stays guarded, and dispatches nothing', async () => {
    const invoke = jest.fn(async () => ({ status: 200 }));
    window.ipcRenderer = { invoke };
    const dispatch = jest.fn();

    const answer = await sendRequestSilently({ item, collectionUid: 'c1', cancelTokenUid: 'cancel' })(dispatch, () => ({ collections: { collections: [collection] }, globalEnvironments }));

    expect(answer).toEqual({ status: 200 });
    const [, sent] = invoke.mock.calls.find(([channel]) => channel === 'renderer:send-silently');
    expect(sent).toMatchObject({
      environment: { uid: 'e1' },
      runtimeVariables: { token: 'abc' },
      cancelTokenUid: 'cancel',
      collection: { globalEnvironmentUids: ['g1'], globalEnvironmentVariables: { region: 'eu' } }
    });
    expect(dispatch).not.toHaveBeenCalled();
  });
});
