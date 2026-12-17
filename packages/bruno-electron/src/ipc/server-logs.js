const { app, ipcMain } = require('electron');
const { createServerLogSourcesStore } = require('../services/server-logs/sources');
const { createServerLogCollector } = require('../services/server-logs');
const { listDockerContainers } = require('../services/server-logs/docker');
const { locateInProject } = require('../services/server-logs/locate');
const { createProjectLinksStore } = require('../services/project-routes/links');

const requireCollectionPath = (collectionPath) => {
  if (typeof collectionPath !== 'string' || !collectionPath) {
    throw new Error('A collection path is required');
  }
};

const createServerLogHandlers = ({ sources, collector, projectLinks, listContainers = listDockerContainers }) => ({
  getSource: ({ collectionPath } = {}) => {
    requireCollectionPath(collectionPath);
    return sources.get(collectionPath);
  },
  setSource: ({ collectionPath, source } = {}) => {
    requireCollectionPath(collectionPath);
    return sources.set(collectionPath, source ?? null);
  },
  listContainers: () => listContainers(),
  mark: ({ collectionPath, requestId } = {}) => {
    requireCollectionPath(collectionPath);
    return collector.mark(collectionPath, requestId);
  },
  collect: ({ markId } = {}) => {
    if (typeof markId !== 'string') return { lines: [], truncated: false, error: 'mark-not-found', source: null };
    return collector.collect(markId);
  },
  // Only inside the project folder the collection is linked to, never a folder the renderer names.
  locate: ({ collectionPath, reportedPath } = {}) => {
    requireCollectionPath(collectionPath);
    return locateInProject(projectLinks.get(collectionPath), reportedPath);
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
    projectLinks: createProjectLinksStore(app.getPath('userData'))
  });

  ipcMain.handle('renderer:server-logs:get-source', (event, params) => handlers.getSource(params));
  ipcMain.handle('renderer:server-logs:set-source', (event, params) => handlers.setSource(params));
  ipcMain.handle('renderer:server-logs:list-containers', () => handlers.listContainers());
  ipcMain.handle('renderer:server-logs:mark', (event, params) => handlers.mark(params));
  ipcMain.handle('renderer:server-logs:collect', (event, params) => handlers.collect(params));
  ipcMain.handle('renderer:server-logs:locate', (event, params) => handlers.locate(params));
};

module.exports = registerServerLogsIpc;
module.exports.createServerLogHandlers = createServerLogHandlers;
