const crypto = require('crypto');
const { app, ipcMain } = require('electron');
const { startAgentServer, HOST, PATH } = require('../services/agent-server');
const { createAgentServerStore } = require('../store/agent-server');
const { createAgentReportHandlers } = require('./agent-report');
const { createProjectLinksStore } = require('../services/project-routes/links');
const { getPreferences } = require('../store/preferences');

// How long a tool waits for the window to answer before telling the agent it could not. The first answer for
// a collection may read its linked project's routes, which takes a while on a large project.
const RENDERER_TIMEOUT_MS = 20000;

const NO_FAILURE_TEXT = 'RestLab has no failed HTTP or GraphQL request to show: in the open collections, no request\'s latest response is a network error or a status of 400 or more.';

/**
 * Asks the window for something only it holds (its requests and responses live in its store) and waits for
 * the answer it invokes back with the same id.
 */
const createRendererAsker = ({ send, timeoutMs = RENDERER_TIMEOUT_MS }) => {
  const pending = new Map();
  return {
    ask: (channel) => new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('RestLab did not answer in time. Is its window open?'));
      }, timeoutMs);
      pending.set(id, ({ answer, error }) => {
        clearTimeout(timer);
        if (error) reject(new Error(error));
        else resolve(answer);
      });
      if (!send(channel, { id })) {
        clearTimeout(timer);
        pending.delete(id);
        reject(new Error('RestLab has no window open.'));
      }
    }),
    // The window answers `answer`, or `error` when it could not collect what was asked.
    answer: ({ id, answer, error } = {}) => {
      const settle = pending.get(id);
      if (!settle) return false;
      pending.delete(id);
      settle({ answer: answer ?? null, error: typeof error === 'string' && error ? error.slice(0, 500) : null });
      return true;
    }
  };
};

const createTools = ({ askRenderer, buildReport }) => ({
  get_last_failure: {
    title: 'Last failed request',
    description: 'The most recent request sent from RestLab that failed (a network error or a status of 400 or more): '
      + 'the request as it was sent, the response, the server log lines of that send if the collection has a log source, '
      + 'and the route in the linked project with its file, line and last commit. Secret values are hidden.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    call: async () => {
      const failure = await askRenderer('main:agent-server:collect-last-failure');
      if (!failure) return NO_FAILURE_TEXT;
      const { text } = await buildReport(failure);
      return text;
    }
  }
});

/**
 * Turns the server on and off as the user asks, and keeps one running instance in step with the saved
 * settings. `start` is `startAgentServer`, injectable for tests.
 */
const createAgentServerController = ({ settings, tools, version, start = startAgentServer }) => {
  let running = null;
  let lastError = null;

  const stopNow = async () => {
    const current = running;
    running = null;
    if (current) await current.close();
  };

  const syncNow = async () => {
    const { enabled, port } = settings.get();
    if (running && (!enabled || running.port !== port)) await stopNow();
    if (!enabled || running) return;
    try {
      running = await start({ port, getToken: settings.token, tools, version });
      lastError = null;
    } catch (error) {
      lastError = error.code === 'EADDRINUSE' ? 'port-in-use' : 'start-failed';
    }
  };

  // One change at a time: two overlapping ones could each start a server and leave one listening after «off».
  let queue = Promise.resolve();
  const queued = (work) => {
    queue = queue.then(work, work);
    return queue;
  };
  const sync = () => queued(syncNow);
  const stop = () => queued(stopNow);

  const status = () => {
    const { enabled, port } = settings.get();
    return {
      enabled,
      port,
      running: Boolean(running),
      url: `http://${HOST}:${port}${PATH}`,
      // Only while on: the screen shows it then, and asking while off must not create one.
      token: enabled ? settings.token() : null,
      error: enabled && !running ? lastError : null
    };
  };

  return {
    status,
    sync,
    stop,
    setEnabled: async (enabled) => {
      settings.setEnabled(enabled);
      await sync();
      return status();
    },
    setPort: async (port) => {
      settings.setPort(port);
      await sync();
      return status();
    },
    // The running server reads the token on every call, so the old one stops working at once.
    regenerateToken: () => {
      settings.regenerateToken();
      return status();
    }
  };
};

let controller = null;

const registerAgentServerIpc = (mainWindow) => {
  const reports = createAgentReportHandlers({
    projectLinks: createProjectLinksStore(app.getPath('userData')),
    getSecurity: () => getPreferences().ai?.security || null
  });
  const asker = createRendererAsker({
    send: (channel, payload) => {
      if (!mainWindow || mainWindow.isDestroyed()) return false;
      mainWindow.webContents.send(channel, payload);
      return true;
    }
  });
  controller = createAgentServerController({
    settings: createAgentServerStore(),
    tools: createTools({ askRenderer: asker.ask, buildReport: reports.build }),
    version: app.getVersion()
  });

  ipcMain.handle('renderer:agent-server:status', () => controller.status());
  ipcMain.handle('renderer:agent-server:set-enabled', (event, { enabled } = {}) => controller.setEnabled(enabled === true));
  ipcMain.handle('renderer:agent-server:set-port', (event, { port } = {}) => controller.setPort(Number(port)));
  ipcMain.handle('renderer:agent-server:regenerate-token', () => controller.regenerateToken());
  // Only the main window holds the requests; an answer from any other page is not taken as RestLab's.
  ipcMain.handle('renderer:agent-server:answer', (event, params) => event.sender === mainWindow.webContents && asker.answer(params));

  controller.sync();
};

const shutdown = () => (controller ? controller.stop() : Promise.resolve());

module.exports = registerAgentServerIpc;
module.exports.shutdown = shutdown;
module.exports.createRendererAsker = createRendererAsker;
module.exports.createAgentServerController = createAgentServerController;
module.exports.createTools = createTools;
module.exports.NO_FAILURE_TEXT = NO_FAILURE_TEXT;
