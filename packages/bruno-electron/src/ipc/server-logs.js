const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { createServerLogSourcesStore } = require('../services/server-logs/sources');
const { createServerLogCollector } = require('../services/server-logs');
const { listDockerContainers } = require('../services/server-logs/docker');
const { locateInProject, canOpenWithDefaultProgram } = require('../services/server-logs/locate');
const { createProjectLinksStore } = require('../services/project-routes/links');

const requireCollectionPath = (collectionPath) => {
  if (typeof collectionPath !== 'string' || !collectionPath) {
    throw new Error('A collection path is required');
  }
};

const createServerLogHandlers = ({ sources, collector, projectLinks, chooseFile, openFile, showInFolder, platform = process.platform, listContainers = listDockerContainers }) => ({
  getSource: ({ collectionPath } = {}) => {
    requireCollectionPath(collectionPath);
    return sources.get(collectionPath);
  },
  // A log file is only ever one the user picked in chooseLogFile's dialog, so the renderer cannot name
  // another file to read. Here a file source may only change its other settings.
  setSource: ({ collectionPath, source } = {}) => {
    requireCollectionPath(collectionPath);
    if (source?.type === 'file' && source.path !== sources.get(collectionPath)?.path) {
      throw new Error('invalid-source');
    }
    return sources.set(collectionPath, source ?? null);
  },
  chooseLogFile: async ({ collectionPath, requestIdHeader } = {}, window) => {
    requireCollectionPath(collectionPath);
    const filePath = await chooseFile(window);
    if (!filePath) return sources.get(collectionPath);
    return sources.set(collectionPath, { type: 'file', path: filePath, requestIdHeader: requestIdHeader === true });
  },
  listContainers: () => listContainers(),
  mark: ({ collectionPath, requestId } = {}) => {
    requireCollectionPath(collectionPath);
    return collector.mark(collectionPath, requestId);
  },
  collect: ({ markId, requestIdSent } = {}) => {
    if (typeof markId !== 'string') return { lines: [], truncated: false, error: 'mark-not-found', matchedCount: 0 };
    return collector.collect(markId, { requestIdSent: requestIdSent !== false });
  },
  // Only inside the project folder the collection is linked to, never a folder the renderer names.
  locate: ({ collectionPath, reportedPath } = {}) => {
    requireCollectionPath(collectionPath);
    return locateInProject(projectLinks.get(collectionPath), reportedPath);
  },
  // Only a file found inside the linked project is opened, and only a source file the system will not run;
  // any other file, or one the system could not open, is shown in its folder instead.
  openLocation: async ({ collectionPath, reportedPath } = {}) => {
    requireCollectionPath(collectionPath);
    const filePath = locateInProject(projectLinks.get(collectionPath), reportedPath);
    if (!filePath) return false;
    if (canOpenWithDefaultProgram(filePath, platform) && !(await openFile(filePath))) return true;
    showInFolder(filePath);
    return true;
  }
});

/**
 * Lets a collection show, next to a response, what its server logged while answering it. Only reads: a
 * container's logs through the user's own `docker` command, or a log file the user chose.
 */
const registerServerLogsIpc = () => {
  const sources = createServerLogSourcesStore(app.getPath('userData'));
  const handlers = createServerLogHandlers({
    sources,
    collector: createServerLogCollector({ sources }),
    projectLinks: createProjectLinksStore(app.getPath('userData')),
    openFile: (filePath) => shell.openPath(filePath),
    showInFolder: (filePath) => shell.showItemInFolder(filePath),
    chooseFile: async (window) => {
      const { canceled, filePaths } = await dialog.showOpenDialog(window, { properties: ['openFile'] });
      return canceled ? null : filePaths[0] || null;
    }
  });

  ipcMain.handle('renderer:server-logs:get-source', (event, params) => handlers.getSource(params));
  ipcMain.handle('renderer:server-logs:set-source', (event, params) => handlers.setSource(params));
  ipcMain.handle('renderer:server-logs:choose-file', (event, params) => handlers.chooseLogFile(params, BrowserWindow.fromWebContents(event.sender)));
  ipcMain.handle('renderer:server-logs:list-containers', () => handlers.listContainers());
  ipcMain.handle('renderer:server-logs:mark', (event, params) => handlers.mark(params));
  ipcMain.handle('renderer:server-logs:collect', (event, params) => handlers.collect(params));
  ipcMain.handle('renderer:server-logs:locate', (event, params) => handlers.locate(params));
  ipcMain.handle('renderer:server-logs:open-location', (event, params) => handlers.openLocation(params));
};

module.exports = registerServerLogsIpc;
module.exports.createServerLogHandlers = createServerLogHandlers;
