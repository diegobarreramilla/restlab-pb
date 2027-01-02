const { app, ipcMain } = require('electron');
const { createProjectLinksStore } = require('../services/project-routes/links');
const { createCodeTracer } = require('../services/code-trace');

const createCodeTraceHandlers = ({ links, tracer }) => ({
  // The window names the port and nothing else: the folder is the one the user linked, and the computer always this one.
  start: async ({ collectionPath, port } = {}) => {
    if (!Number.isInteger(port) || port < 1 || port > 65535) return { error: 'not-listening' };
    const projectPath = typeof collectionPath === 'string' ? links.get(collectionPath) : null;
    return projectPath ? tracer.start({ projectPath, port }) : { error: 'no-project' };
  },
  collect: ({ traceId, method, url, status } = {}) => tracer.collect({ traceId, method, url, status }),
  cancel: async ({ traceId } = {}) => {
    await tracer.cancel(traceId);
  }
});

/** Lets a collection show which code of its linked server answered each request, while the user has it on. */
const registerCodeTraceIpc = () => {
  const tracer = createCodeTracer();
  const handlers = createCodeTraceHandlers({ links: createProjectLinksStore(app.getPath('userData')), tracer });

  ipcMain.handle('renderer:code-trace:start', (event, params) => handlers.start(params));
  ipcMain.handle('renderer:code-trace:collect', (event, params) => handlers.collect(params));
  ipcMain.handle('renderer:code-trace:cancel', (event, params) => handlers.cancel(params));
  app.on('before-quit', () => tracer.closeAll());
};

module.exports = registerCodeTraceIpc;
module.exports.createCodeTraceHandlers = createCodeTraceHandlers;
