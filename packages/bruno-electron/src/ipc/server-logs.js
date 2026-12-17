const { app, ipcMain } = require('electron');
const { createServerLogSourcesStore } = require('../services/server-logs/sources');
const { createServerLogCollector } = require('../services/server-logs');
const { listDockerContainers } = require('../services/server-logs/docker');

const requireCollectionPath = (collectionPath) => {
  if (typeof collectionPath !== 'string' || !collectionPath) {
    throw new Error('A collection path is required');
  }
};

const createServerLogHandlers = ({ sources, collector, listContainers = listDockerContainers }) => ({
  getSource: ({ collectionPath } = {}) => {
    requireCollectionPath(collectionPath);
    return sources.get(collectionPath);
  },
  setSource: ({ collectionPath, source } = {}) => {
    requireCollectionPath(collectionPath);
    return sources.set(collectionPath, source ?? null);
  },
  listContainers: () => listContainers(),
  mark: ({ collectionPath } = {}) => {
    requireCollectionPath(collectionPath);
    return collector.mark(collectionPath);
  },
  collect: ({ markId } = {}) => {
    if (typeof markId !== 'string') return { lines: [], truncated: false, error: 'mark-not-found', source: null };
    return collector.collect(markId);
  }
});

/**
 * Lets a collection show, next to a response, what its server logged while answering it. Only reads: a
 * container's logs through the user's own `docker` command, or a log file the user chose.
 */
const registerServerLogsIpc = () => {
  const sources = createServerLogSourcesStore(app.getPath('userData'));
  const handlers = createServerLogHandlers({ sources, collector: createServerLogCollector({ sources }) });

  ipcMain.handle('renderer:server-logs:get-source', (event, params) => handlers.getSource(params));
  ipcMain.handle('renderer:server-logs:set-source', (event, params) => handlers.setSource(params));
  ipcMain.handle('renderer:server-logs:list-containers', () => handlers.listContainers());
  ipcMain.handle('renderer:server-logs:mark', (event, params) => handlers.mark(params));
  ipcMain.handle('renderer:server-logs:collect', (event, params) => handlers.collect(params));
};

module.exports = registerServerLogsIpc;
module.exports.createServerLogHandlers = createServerLogHandlers;
