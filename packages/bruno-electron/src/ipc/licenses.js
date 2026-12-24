const path = require('path');
const { app, ipcMain, shell } = require('electron');

const NOTICES_FILE = 'third-party-notices.txt';

// Written when an installer is built (scripts/third-party-notices.js), so it lists what that version ships
const noticesPath = () => (app.isPackaged
  ? path.join(process.resourcesPath, 'data', NOTICES_FILE)
  : path.join(app.getAppPath(), 'resources', 'data', NOTICES_FILE));

const registerLicensesIpc = () => {
  ipcMain.handle('renderer:open-third-party-licenses', async () => {
    const error = await shell.openPath(noticesPath());
    if (error) throw new Error(error);
  });
};

module.exports = registerLicensesIpc;
