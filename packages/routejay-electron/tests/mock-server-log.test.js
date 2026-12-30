const mockSend = jest.fn();

jest.mock('electron', () => ({
  BrowserWindow: {
    getAllWindows: () => [{ isDestroyed: () => false, webContents: { send: mockSend } }]
  }
}));

const fs = require('fs');
const os = require('os');
const path = require('path');
const mockServer = require('../src/app/mock-server/mock-server');
const { saveMockResponse, saveMockServer } = require('../src/app/mock-server/mock-server-store');

const LOG_CHANNEL = 'main:mock-server-request-log-batch';
const FLUSH_WAIT_MS = 400;

const broadcastEntries = () => mockSend.mock.calls
  .filter(([channel]) => channel === LOG_CHANNEL)
  .flatMap(([, { entries }]) => entries);

const afterFlush = () => new Promise((resolve) => setTimeout(resolve, FLUSH_WAIT_MS));

describe('the request log of a mock server', () => {
  let workspacePath;
  let mockServerUid;
  let baseUrl;

  beforeEach(async () => {
    mockSend.mockClear();
    workspacePath = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-mock-log-'));
    const port = await mockServer.suggestPort(4700);
    mockServerUid = saveMockServer(workspacePath, { name: 'Log', port, sourceType: 'manual' }).uid;
    saveMockResponse({ mockServerUid, workspacePath }, {
      name: 'users',
      request: { method: 'GET', url: '/users' },
      response: { status: 200, body: { type: 'json', content: '[]' } }
    });
    await mockServer.start({ mockServerUid, workspacePath, port });
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    await mockServer.stopAll();
    fs.rmSync(workspacePath, { recursive: true, force: true });
  });

  it('broadcasts each request once', async () => {
    await mockServer.tryMockRequest({ url: `${baseUrl}/users` });
    await mockServer.tryMockRequest({ url: `${baseUrl}/users`, method: 'HEAD' });
    await afterFlush();
    expect(broadcastEntries().map(({ method, statusCode }) => [method, statusCode])).toEqual([['GET', 200], ['HEAD', 200]]);
  });

  it('does not broadcast again what a window has just read', async () => {
    await mockServer.tryMockRequest({ url: `${baseUrl}/users` });
    expect(mockServer.getLog(mockServerUid)).toHaveLength(1);
    await afterFlush();
    expect(broadcastEntries()).toEqual([]);
  });

  it('does not bring back what was cleared', async () => {
    await mockServer.tryMockRequest({ url: `${baseUrl}/users` });
    mockServer.clearLog(mockServerUid);
    await afterFlush();
    expect(broadcastEntries()).toEqual([]);
    expect(mockServer.getLog(mockServerUid)).toEqual([]);
  });

  it('answers with the responses saved while it runs', async () => {
    const location = { mockServerUid, workspacePath };
    saveMockResponse(location, { name: 'pets', request: { method: 'GET', url: '/pets' }, response: { status: 201, body: { type: 'json', content: '{}' } } });
    expect(await mockServer.refreshRoutes(mockServerUid, location)).toEqual({ routeCount: 2, exampleCount: 2 });
    expect((await mockServer.tryMockRequest({ url: `${baseUrl}/pets` })).status).toBe(201);
  });
});
