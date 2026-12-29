const fs = require('fs');
const os = require('os');
const path = require('path');

const mockUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'openapi-auto-check-'));
const handlers = {};
jest.mock('electron', () => ({
  app: { getPath: () => mockUserData },
  ipcMain: { handle: (channel, fn) => { handlers[channel] = fn; }, on: () => {} }
}));

const mockGet = jest.fn();
jest.mock('../../src/ipc/network/axios-instance', () => ({ makeAxiosInstance: () => ({ get: mockGet }) }));
jest.mock('../../src/utils/collection', () => ({ getEnvVars: () => ({}) }));
jest.mock('../../src/store/process-env', () => ({ getProcessEnvVars: () => ({}) }));
jest.mock('../../src/ipc/network/cert-utils', () => ({ getCertsAndProxyConfig: async () => ({}) }));

const registerOpenAPISyncIpc = require('../../src/ipc/openapi-sync');
const { checkOpenApiUpdates, cleanupSpecFilesForCollection } = registerOpenAPISyncIpc;

const SOURCE = 'https://specs.example.test/openapi.json';
const spec = JSON.stringify({ openapi: '3.0.3', info: { title: 'Pets', version: '1' }, paths: {} });

registerOpenAPISyncIpc({ webContents: { send: () => {} } });

beforeEach(() => {
  mockGet.mockReset();
  mockGet.mockResolvedValue({ data: spec });
});

afterAll(() => fs.rmSync(mockUserData, { recursive: true, force: true }));

describe('automatic OpenAPI checks', () => {
  it('does not call a source that only the collection file names', async () => {
    const result = await checkOpenApiUpdates({ collectionPath: '/collections/shared', sourceUrl: SOURCE });

    expect(result).toEqual({ hasUpdates: false, notUsedHere: true });
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('checks on its own once the user compared the source by hand', async () => {
    await handlers['renderer:compare-openapi-specs']({}, { collectionPath: '/collections/compared', sourceUrl: SOURCE });
    mockGet.mockClear();

    const result = await checkOpenApiUpdates({ collectionPath: '/collections/compared', sourceUrl: SOURCE });

    expect(result.notUsedHere).toBeUndefined();
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('still skips a different URL for a collection whose source was compared', async () => {
    await handlers['renderer:compare-openapi-specs']({}, { collectionPath: '/collections/changed', sourceUrl: SOURCE });

    const result = await checkOpenApiUpdates({ collectionPath: '/collections/changed', sourceUrl: 'https://other.example.test/spec.json' });

    expect(result.notUsedHere).toBe(true);
  });

  it('checks on its own a source the user connected or synced (an entry in metadata.json)', async () => {
    const specsDir = path.join(mockUserData, 'specs');
    fs.mkdirSync(specsDir, { recursive: true });
    fs.writeFileSync(path.join(specsDir, 'metadata.json'), JSON.stringify({ '/collections/synced': [{ filename: 'a.json', sourceUrl: SOURCE }] }));

    const result = await checkOpenApiUpdates({ collectionPath: '/collections/synced', sourceUrl: SOURCE });

    expect(result.notUsedHere).toBeUndefined();
  });

  it('forgets the permission when the collection is removed', async () => {
    await handlers['renderer:compare-openapi-specs']({}, { collectionPath: '/collections/removed', sourceUrl: SOURCE });

    cleanupSpecFilesForCollection('/collections/removed');

    expect((await checkOpenApiUpdates({ collectionPath: '/collections/removed', sourceUrl: SOURCE })).notUsedHere).toBe(true);
  });
});
