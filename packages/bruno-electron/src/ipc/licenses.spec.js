const path = require('path');

const mockElectron = { app: { isPackaged: false, getAppPath: () => 'app' }, ipcMain: { handle: jest.fn() }, shell: { openPath: jest.fn() } };
jest.mock('electron', () => mockElectron);

const registerLicensesIpc = require('./licenses');

const open = () => {
  registerLicensesIpc();
  return mockElectron.ipcMain.handle.mock.calls.at(-1)[1]();
};

describe('renderer:open-third-party-licenses', () => {
  afterEach(() => {
    mockElectron.app.isPackaged = false;
    delete process.resourcesPath;
  });

  it('opens the file that ships with the installed app', async () => {
    mockElectron.app.isPackaged = true;
    process.resourcesPath = 'resources';
    mockElectron.shell.openPath.mockResolvedValue('');
    await open();
    expect(mockElectron.shell.openPath).toHaveBeenLastCalledWith(path.join('resources', 'data', 'third-party-notices.txt'));
  });

  it('reports that the file could not be opened', async () => {
    mockElectron.shell.openPath.mockResolvedValue('No such file');
    await expect(open()).rejects.toThrow('No such file');
  });
});
