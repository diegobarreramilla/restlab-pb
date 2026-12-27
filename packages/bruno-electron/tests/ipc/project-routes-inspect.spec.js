jest.mock('electron', () => ({ app: { getPath: () => '/tmp', on: jest.fn() }, BrowserWindow: {}, dialog: {}, ipcMain: { handle: jest.fn() } }));
jest.mock('../../src/ipc/openapi-discovery', () => ({ discoverOpenApiSpec: jest.fn() }));

const fs = require('fs');
const os = require('os');
const path = require('path');
const { inspectChosenFolder } = require('../../src/ipc/project-routes');
const { closeProjectReader } = require('../../src/services/project-routes/reader');

describe('renderer:project-routes:inspect', () => {
  afterAll(closeProjectReader);

  it('says what the folder holds', async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'inspect-ipc-'));
    try {
      await expect(inspectChosenFolder({ projectPath: folder })).resolves.toEqual({ projectPath: folder, servers: [], parts: [] });
    } finally {
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  });

  it.each([[undefined], [{}], [{ projectPath: 42 }], [{ projectPath: '../shop' }]])('refuses %p, which is no folder the user chose', (request) => {
    expect(() => inspectChosenFolder(request)).toThrow('Invalid project folder');
  });
});
