import path from 'path';
import { saveSecurityProbeRequest } from './actions';

// jsdom does not tell which system it runs on, and the app builds its paths for the one it finds
jest.mock('platform', () => ({
  os: {
    family: process.platform === 'win32' ? 'Windows' : 'Linux'
  }
}));

jest.mock('nanoid', () => {
  let counter = 0;
  const next = () => String(++counter).padStart(21, 'u');
  return { nanoid: next, customAlphabet: () => next };
});

const request = { uid: 'item-uid-aaaaaaaaaaaaa', type: 'http-request', name: 'get user', seq: 1, request: { method: 'GET', url: '{{host}}/users/1', params: [], headers: [], body: { mode: 'none' }, auth: { mode: 'inherit' }, assertions: [] }, settings: { encodeUrl: true } };

const stateWith = (items, format = 'yml') => () => ({
  collections: {
    collections: [{ uid: 'col-uid', pathname: '/collections/api', format, root: { request: { headers: [] } }, environments: [], items }]
  }
});

const run = async (items, format) => {
  const getState = stateWith(items, format);
  const actions = [];
  const dispatch = jest.fn((action) => (typeof action === 'function' ? action(dispatch, getState) : actions.push(action)));
  await saveSecurityProbeRequest({ collectionUid: 'col-uid', itemUid: request.uid, mode: 'no-auth', credentialNames: [] })(dispatch, getState);
  return actions;
};

const newRequestCall = () => window.ipcRenderer.invoke.mock.calls.find(([channel]) => channel === 'renderer:new-request');

describe('saveSecurityProbeRequest', () => {
  beforeEach(() => {
    // A folder named Security is taken on disk, so the main process creates `Security 1`.
    window.ipcRenderer = { invoke: jest.fn((channel) => Promise.resolve(channel === 'renderer:new-folder' ? { pathname: '/collections/api/Security 1', name: 'Security 1' } : undefined)) };
  });

  it('creates the Security folder when it is missing and writes the probe there, then opens it', async () => {
    const actions = await run([request]);

    expect(window.ipcRenderer.invoke.mock.calls.some(([channel, folder]) => channel === 'renderer:new-folder' && folder.pathname === path.join('/collections/api', 'Security'))).toBe(true);
    const [, fullPath, saved] = newRequestCall();
    expect(fullPath).toBe(path.join('/collections/api/Security 1', 'get user (without credentials).yml'));
    expect(saved).toMatchObject({ name: 'get user (without credentials)', seq: 1, request: { auth: { mode: 'none' } } });
    expect(saved.request.assertions).toEqual([expect.objectContaining({ name: 'res.status', value: 'in 401, 403', enabled: true })]);
    expect(saved.uid).not.toBe(request.uid);
    expect(actions.find((action) => action.payload?.type === 'OPEN_REQUEST').payload).toMatchObject({ collectionUid: 'col-uid', itemPathname: fullPath });
  });

  it('names the file for the collection\'s format', async () => {
    await run([request], 'bru');
    expect(newRequestCall()[1]).toBe(path.join('/collections/api/Security 1', 'get user (without credentials).bru'));
  });

  it('reuses an existing Security folder, whatever the case of its name, and numbers the request after the ones already in it', async () => {
    const folder = { uid: 'folder-uid-aaaaaaaaaaa', type: 'folder', name: 'security', pathname: '/collections/api/Security', items: [{ uid: 'x', type: 'http-request', name: 'older probe' }] };
    await run([request, folder]);

    expect(window.ipcRenderer.invoke.mock.calls.some(([channel]) => channel === 'renderer:new-folder')).toBe(false);
    const [, fullPath, saved] = newRequestCall();
    expect(fullPath).toBe(path.join('/collections/api/Security', 'get user (without credentials).yml'));
    expect(saved.seq).toBe(2);
  });

  it('writes nothing when a saved copy could not repeat the probe', async () => {
    const getState = () => {
      const state = stateWith([request])();
      state.collections.collections[0].root.request.headers = [{ name: 'Authorization', value: 'Bearer {{token}}', enabled: true }];
      return state;
    };
    await expect(saveSecurityProbeRequest({ collectionUid: 'col-uid', itemUid: request.uid, mode: 'no-auth' })(jest.fn(), getState)).rejects.toThrow('inherited-credential-headers');
    expect(window.ipcRenderer.invoke).not.toHaveBeenCalled();
  });
});
