const { ipcMain } = require('electron');
const { productionEnvironments } = require('../store/production-environments');

const isText = (value) => typeof value === 'string' && value.length > 0;

const registerProductionEnvironmentsIpc = (mainWindow) => {
  const store = productionEnvironments();
  const send = (marks) => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('main:load-production-environments', marks);
  };
  store.setOnChange(send);
  ipcMain.on('main:renderer-ready', () => send(store.getMarks()));

  // `globalEnvironmentUid` for a global environment; `collectionPath` and `name` for one of a collection.
  ipcMain.handle('renderer:set-production-environment', (event, { collectionPath, name, globalEnvironmentUid, marked } = {}) => {
    if (isText(globalEnvironmentUid)) return store.setGlobalEnvironment(globalEnvironmentUid, marked === true);
    if (!isText(collectionPath) || !isText(name)) throw new Error('invalid-environment');
    return store.setCollectionEnvironment(collectionPath, name, marked === true);
  });
};

module.exports = registerProductionEnvironmentsIpc;
