const crypto = require('crypto');
const { app, ipcMain } = require('electron');
const { startAgentServer, HOST, PATH } = require('../services/agent-server');
const { createAgentServerStore } = require('../store/agent-server');
const { createAgentReportHandlers } = require('./agent-report');
const { formatDrift } = require('../services/agent-drift');
const { formatProblems, formatJourney, formatResponseTest, formatMissingRequests } = require('../services/agent-collections');
const { parseLocation } = require('../services/agent-report');
const { lastCommitsOf } = require('../services/project-routes/last-commit');
const { createProjectLinksStore } = require('../services/project-routes/links');
const { getPreferences } = require('../store/preferences');

// How long a tool waits for the window to answer before telling the agent it could not. The first answer for
// a collection may read its linked project's routes, which takes a while on a large project.
const RENDERER_TIMEOUT_MS = 20000;
// A send can wait on a slow server, or on the user filling in a prompt variable. Longer than the window's own
// wait for the send (SEND_WAIT_MS in the app's collection actions), so its reason reaches the agent.
const RERUN_TIMEOUT_MS = 5 * 60 * 1000;

const NO_FAILURE_TEXT = 'Routejay has no failed HTTP or GraphQL request to show: in the open collections, no request\'s latest response is a network error or a status of 400 or more.';

/**
 * Asks the window for something only it holds (its requests and responses live in its store) and waits for
 * the answer it invokes back with the same id.
 */
const createRendererAsker = ({ send, timeoutMs = RENDERER_TIMEOUT_MS }) => {
  const pending = new Map();
  return {
    ask: (channel, params = {}, { timeoutMs: waitMs = timeoutMs } = {}) => new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Routejay did not answer in time. Is its window open?'));
      }, waitMs);
      pending.set(id, ({ answer, error }) => {
        clearTimeout(timer);
        if (error) reject(new Error(error));
        else resolve(answer);
      });
      if (!send(channel, { ...params, id })) {
        clearTimeout(timer);
        pending.delete(id);
        reject(new Error('Routejay has no window open.'));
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

// The window's uid for a request: the agent passes it back to name the request it means.
const requestIdNote = (requestId) => (typeof requestId === 'string' && requestId
  ? `\n\nRoutejay request id: ${requestId} (pass it as requestId to rerun_request to send this request again, or to propose_request_change to change it).`
  : '');

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const BODY_MODES = ['none', 'json', 'text', 'xml'];
const MAX_HEADERS = 100;
// Small enough that a whole proposal fits in the server's 1 MB request limit, even escaped.
const MAX_TEXT = 256 * 1024;
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
// What the reports put in place of a secret: copied back, it would overwrite the user's real value.
const REDACTION_MARK = /<redacted(?::\d+)?>|<truncated>/;

const isText = (value, max, { empty = true } = {}) => typeof value === 'string' && value.length <= max && (empty || value.length > 0);
const isHeaderName = (value) => isText(value, 500, { empty: false }) && HEADER_NAME.test(value);
const isHeaderValue = (value) => isText(value, 8000) && !/[\r\n]/.test(value);

/** The change an agent proposes, kept to what Routejay knows how to apply; throws with what is wrong. */
const checkProposal = (args) => {
  const fail = (what) => {
    throw new Error(`propose_request_change: ${what}`);
  };
  if (!isPlainObject(args)) fail('the arguments must be an object.');
  const { requestId, summary, method, url, setHeaders, removeHeaders, body, graphql } = args;
  if (!isText(requestId, 200, { empty: false })) fail('requestId must be the id that another Routejay tool gave.');
  if (!isText(summary, 500, { empty: false })) fail('summary must say in a sentence what the change does and why (500 characters at most).');

  const change = {};
  if (method !== undefined) {
    if (!METHODS.includes(method)) fail(`method must be one of ${METHODS.join(', ')}.`);
    change.method = method;
  }
  if (url !== undefined) {
    if (!isText(url, 8000, { empty: false })) fail('url must be a non-empty string.');
    change.url = url;
  }
  if (setHeaders !== undefined) {
    const valid = Array.isArray(setHeaders) && setHeaders.length <= MAX_HEADERS && setHeaders.every((header) => isPlainObject(header)
      && isHeaderName(header.name) && isHeaderValue(header.value)
      && (header.enabled === undefined || typeof header.enabled === 'boolean'));
    if (!valid) fail(`setHeaders must be a list of at most ${MAX_HEADERS} { name, value, enabled? }, with a valid header name and a value on one line.`);
    change.setHeaders = setHeaders.map(({ name, value, enabled = true }) => ({ name, value, enabled }));
  }
  if (removeHeaders !== undefined) {
    if (!Array.isArray(removeHeaders) || removeHeaders.length > MAX_HEADERS || !removeHeaders.every(isHeaderName)) {
      fail('removeHeaders must be a list of header names.');
    }
    change.removeHeaders = removeHeaders;
  }
  if (body !== undefined) {
    if (!isPlainObject(body) || !BODY_MODES.includes(body.mode) || (body.content !== undefined && !isText(body.content, MAX_TEXT))) {
      fail(`body must be { mode: ${BODY_MODES.join(' | ')}, content }.`);
    }
    change.body = { mode: body.mode, ...(body.mode !== 'none' && { content: body.content ?? '' }) };
  }
  if (graphql !== undefined) {
    const valid = isPlainObject(graphql) && (graphql.query === undefined || isText(graphql.query, MAX_TEXT))
      && (graphql.variables === undefined || isText(graphql.variables, MAX_TEXT)) && (graphql.query !== undefined || graphql.variables !== undefined);
    if (!valid) fail('graphql must be { query?, variables? } with strings.');
    change.graphql = { ...(graphql.query !== undefined && { query: graphql.query }), ...(graphql.variables !== undefined && { variables: graphql.variables }) };
  }
  if (!Object.keys(change).length) fail('propose at least one of method, url, setHeaders, removeHeaders, body or graphql.');
  if (REDACTION_MARK.test(JSON.stringify(change))) {
    fail('the change holds a mark that stands for a hidden value (<redacted>, <truncated>); write {{variableName}} instead.');
  }
  return { requestId, summary, change };
};

const REQUEST_ID_OR_ON_SCREEN = {
  type: 'string',
  description: 'The Routejay request id that another tool gave. Left out, it is the request the user has on screen.'
};

// The requestId of a tool that also takes none, for the request on screen; throws when it is something else.
const checkRequestId = (tool, args) => {
  const requestId = isPlainObject(args) ? args.requestId : null;
  if (requestId !== undefined && !isText(requestId, 200, { empty: false })) throw new Error(`${tool}: requestId must be the id that another Routejay tool gave.`);
  return requestId;
};

// git on a large repository can be slow; past this, the agent gets the differences without the commits.
const ROUTE_COMMITS_DEADLINE_MS = 8000;

const withDeadline = (promise, ms) => {
  let timer;
  const deadline = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Took too long')), ms);
  });
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer));
};

const createTools = ({ askRenderer, buildReport, findRouteCommits = async () => ({}), routeCommitsDeadlineMs = ROUTE_COMMITS_DEADLINE_MS }) => {
  // One send at a time: each goes out with the user's credentials, and two of the same request would race.
  let rerunning = false;
  return {
    get_last_failure: {
      title: 'Last failed request',
      annotations: { readOnlyHint: true, openWorldHint: false },
      description: 'The most recent request sent from Routejay that failed (a network error or a status of 400 or more): '
        + 'the request as it was sent, the response, the server log lines of that send if the collection has a log source, '
        + 'and the route in the linked project with its file, line and last commit. Secret values are hidden.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      call: async () => {
        const failure = await askRenderer('main:agent-server:collect-last-failure');
        if (!failure) return NO_FAILURE_TEXT;
        const { requestId, ...report } = failure;
        const { text } = await buildReport(report);
        return `${text}${requestIdNote(requestId)}`;
      }
    },
    get_drift: {
      title: 'Differences with the project\'s code',
      annotations: { readOnlyHint: true, openWorldHint: false },
      description: 'For each open collection linked to a project folder, where its saved requests and the project\'s routes '
        + '(read from the code or from an OpenAPI file in the folder) no longer agree: routes with no request, requests whose '
        + 'route is gone, changed methods, renamed path parameters and routes most likely renamed, with the file and line '
        + 'of each route, the last commit of that file when the project is a Git repository, and the Routejay request id. '
        + 'With an OpenAPI file, also the query parameters, headers and body fields a request lacks, sends without the description having them, or sends with another type.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      call: async () => {
        const answer = await askRenderer('main:agent-server:collect-drift');
        const collections = Array.isArray(answer?.collections) ? answer.collections : [];
        // A repository that would run commands is not read until the user trusts it; a lookup that fails only
        // leaves the commits out.
        const commits = await withDeadline(findRouteCommits(collections), routeCommitsDeadlineMs).catch(() => ({}));
        return formatDrift({ collections }, commits);
      }
    },
    check_collections: {
      title: 'Check the collections',
      annotations: { readOnlyHint: true, openWorldHint: false },
      description: 'Problems in the collections open in Routejay that will make a request fail, found without sending anything: '
        + 'variables that nothing defines, variables that some environments lack, requests with no URL and names repeated in a '
        + 'folder. It gives names and Routejay request ids, never the values of variables.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      call: async () => formatProblems(await askRenderer('main:agent-server:check-collections'))
    },
    get_request_journey: {
      title: 'Where a request takes its values from',
      annotations: { readOnlyHint: true, openWorldHint: false },
      description: 'For a request open in Routejay: each variable it uses and where it comes from (the answer of another request, '
        + 'an environment, a folder, nothing), whether it has a value now, the requests to send before it and in what order, and '
        + 'the ones that take a value from its answer. Nothing is sent, and the values are not given.',
      inputSchema: {
        type: 'object',
        properties: { requestId: REQUEST_ID_OR_ON_SCREEN },
        additionalProperties: false
      },
      call: async (args = {}) => formatJourney(await askRenderer('main:agent-server:collect-journey', { requestId: checkRequestId('get_request_journey', args) }))
    },
    rerun_request: {
      title: 'Send a request again',
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
      description: 'Sends a request again from Routejay exactly as the user last sent it, with the secret values, tokens and '
        + 'environment the app holds; the report you get back hides them. It goes out whole: its method and body too, so a '
        + 'POST, PUT or DELETE changes data on the server again, and its scripts run. Routejay refuses when the request, its '
        + 'folder or collection settings or the environment changed since that send, or while it is being sent. Use it to '
        + 'check a fix in the server. Gives back the outcome before and the new response, as get_last_failure does. '
        + 'Without requestId it sends the last failed request. Routejay opens the request on screen and shows the change.',
      inputSchema: {
        type: 'object',
        properties: {
          requestId: { type: 'string', description: 'The Routejay request id that another tool gave.' }
        },
        additionalProperties: false
      },
      call: async (args = {}) => {
        const { requestId } = isPlainObject(args) ? args : { requestId: null };
        if (requestId !== undefined && (typeof requestId !== 'string' || !requestId || requestId.length > 200)) {
          throw new Error('requestId must be the id that another Routejay tool gave.');
        }
        if (rerunning) throw new Error('Routejay is already sending a request for you. Ask again when it has finished.');
        rerunning = true;
        try {
          const sent = await askRenderer('main:agent-server:rerun-request', { requestId }, { timeoutMs: RERUN_TIMEOUT_MS });
          if (!sent) return NO_FAILURE_TEXT;
          const { requestId: sentId, ...report } = sent;
          const { text } = await buildReport(report);
          return `${text}${requestIdNote(sentId)}`;
        } finally {
          rerunning = false;
        }
      }
    },
    propose_missing_requests: {
      title: 'Propose creating the missing requests',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      description: 'For a collection whose linked project has routes that no request calls (get_drift lists them): takes the user to '
        + 'where Routejay creates those requests from the code, for them to choose which ones. Nothing is created or sent by this call.',
      inputSchema: {
        type: 'object',
        properties: { collection: { type: 'string', description: 'The name of the collection, when several lack requests.' } },
        additionalProperties: false
      },
      call: async (args = {}) => {
        const collectionName = isPlainObject(args) ? args.collection : null;
        if (collectionName !== undefined && !isText(collectionName, 300, { empty: false })) {
          throw new Error('propose_missing_requests: collection must be the name of an open collection.');
        }
        return formatMissingRequests(await askRenderer('main:agent-server:propose-missing-requests', { collectionName }));
      }
    },
    propose_response_test: {
      title: 'Propose a test from the last response',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      description: 'Turns the last good response of a request into a test of it, as an unsaved change for the user to review and '
        + 'save or discard: nothing is sent or saved. The test fails when the status, a field or its type changes. With '
        + 'checkValues it also expects the same values, except those that look secret, a date or an identifier: use it only when '
        + 'the values do not change from one send to the next. Routejay refuses when the last response is a failure, when the '
        + 'request changed since, while the user has unsaved changes in it, and when the user has autosave on.',
      inputSchema: {
        type: 'object',
        properties: {
          requestId: REQUEST_ID_OR_ON_SCREEN,
          checkValues: { type: 'boolean', description: 'Also expect the same values. Off when left out.' }
        },
        additionalProperties: false
      },
      call: async (args = {}) => {
        const requestId = checkRequestId('propose_response_test', args);
        const { checkValues = false } = args;
        if (typeof checkValues !== 'boolean') throw new Error('propose_response_test: checkValues must be true or false.');
        return formatResponseTest(await askRenderer('main:agent-server:propose-response-test', { requestId, checkValues }));
      }
    },
    propose_request_change: {
      title: 'Propose a change to a request',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      description: 'Puts a change to a request in Routejay as unsaved changes, for the user to review and save or discard: '
        + 'nothing is saved or sent. Give requestId (from another Routejay tool), a one-sentence summary for the user, and any of '
        + 'method, url, setHeaders (headers to add or change, by name; the others stay), removeHeaders (names), body (HTTP: '
        + '{ mode: none | json | text | xml, content }) or graphql ({ query, variables } as strings). The report you read '
        + 'shows the request as sent, with variables filled in and secrets hidden: write {{variableName}} where a variable or '
        + 'a secret goes, never a value from the report. Routejay refuses while the user has unsaved changes in the request, '
        + 'while it is being sent, and when the user has autosave on. rerun_request refuses the request while the change is '
        + 'unsaved and until the user sends it.',
      inputSchema: {
        type: 'object',
        properties: {
          requestId: { type: 'string' },
          summary: { type: 'string', maxLength: 500 },
          method: { type: 'string', enum: METHODS },
          url: { type: 'string' },
          setHeaders: {
            type: 'array',
            maxItems: MAX_HEADERS,
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, value: { type: 'string' }, enabled: { type: 'boolean' } },
              required: ['name', 'value'],
              additionalProperties: false
            }
          },
          removeHeaders: { type: 'array', maxItems: MAX_HEADERS, items: { type: 'string' } },
          body: {
            type: 'object',
            properties: { mode: { type: 'string', enum: BODY_MODES }, content: { type: 'string' } },
            required: ['mode'],
            additionalProperties: false
          },
          graphql: {
            type: 'object',
            properties: { query: { type: 'string' }, variables: { type: 'string' } },
            additionalProperties: false
          }
        },
        required: ['requestId', 'summary'],
        additionalProperties: false
      },
      call: async (args) => {
        const proposal = checkProposal(args);
        const { requestName } = await askRenderer('main:agent-server:propose-change', proposal);
        return `Routejay put the change in «${requestName}» as unsaved changes and opened it. The user reviews it and saves it `
          + 'or discards it; you cannot save it. Once the user has saved and sent it, rerun_request can send it again.';
      }
    }
  };
};

// An agent counts as connected while it called in this long: MCP over plain HTTP has no open connection to watch,
// and an agent calls only when its session starts and when it uses a tool. The window says how long, from the
// status's `agentActiveMinutes`.
const AGENT_ACTIVE_MS = 15 * 60 * 1000;

/**
 * Turns the server on and off as the user asks, and keeps one running instance in step with the saved
 * settings. `start` is `startAgentServer`, injectable for tests. `onChange(status)` runs whenever what
 * `status()` returns changes, including an agent's call and the moment it stops counting as connected.
 */
const createAgentServerController = ({ settings, tools, version, start = startAgentServer, onChange = () => {}, now = Date.now, activeMs = AGENT_ACTIVE_MS }) => {
  let running = null;
  let lastError = null;
  // The last agent that called the running server: { name, lastCallAt }; name is null until one says it.
  let agent = null;
  let agentTimer = null;
  // Each started server reports its calls under its own number; a server that is closing still answers the calls
  // it already read, and those must not show an agent on the server that replaces it.
  let serverNumber = 0;

  const forgetAgent = () => {
    clearTimeout(agentTimer);
    agentTimer = null;
    agent = null;
  };

  const status = () => {
    const { enabled, port } = settings.get();
    return {
      enabled,
      port,
      running: Boolean(running),
      url: `http://${HOST}:${port}${PATH}`,
      // Only while on: the screen shows it then, and asking while off must not create one.
      token: enabled ? settings.token() : null,
      error: enabled && !running ? lastError : null,
      agent: running && agent ? { ...agent } : null,
      agentActiveMinutes: Math.round(activeMs / 60000)
    };
  };

  const changed = () => {
    try {
      onChange(status());
    } catch (error) {
      // A closed window must not break the server.
    }
  };

  const agentCalled = ({ clientName }) => {
    agent = { name: clientName || agent?.name || null, lastCallAt: now() };
    clearTimeout(agentTimer);
    agentTimer = setTimeout(() => {
      forgetAgent();
      changed();
    }, activeMs);
    agentTimer.unref?.();
    changed();
  };

  const stopNow = async () => {
    const current = running;
    running = null;
    serverNumber += 1;
    forgetAgent();
    if (current) await current.close();
  };

  const syncNow = async () => {
    const { enabled, port } = settings.get();
    if (running && (!enabled || running.port !== port)) await stopNow();
    if (!enabled || running) return;
    serverNumber += 1;
    const ownNumber = serverNumber;
    const onCall = (call) => {
      if (ownNumber === serverNumber) agentCalled(call);
    };
    try {
      running = await start({ port, getToken: settings.token, tools, version, onCall });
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

  const syncAndNotify = async () => {
    await sync();
    changed();
    return status();
  };

  return {
    status,
    sync: syncAndNotify,
    stop,
    setEnabled: async (enabled) => {
      settings.setEnabled(enabled);
      return syncAndNotify();
    },
    setPort: async (port) => {
      settings.setPort(port);
      return syncAndNotify();
    },
    // The running server reads the token on every call, so the old one stops working at once, and the agent
    // that held it is no longer connected.
    regenerateToken: () => {
      settings.regenerateToken();
      forgetAgent();
      changed();
      return status();
    }
  };
};

let controller = null;

// The newest commit of each route file named in the differences, read in the project linked to each collection.
const createRouteCommitsFinder = ({ projectLinks, findLastCommits = lastCommitsOf }) => async (collections) => {
  const commits = {};
  for (const { collectionPath, findings } of collections) {
    const projectPath = projectLinks.get(collectionPath);
    if (!projectPath) continue;
    const files = (findings || []).map((finding) => parseLocation(finding.route?.location)?.file).filter(Boolean);
    commits[collectionPath] = await findLastCommits(projectPath, files);
  }
  return commits;
};

const registerAgentServerIpc = (mainWindow) => {
  const projectLinks = createProjectLinksStore(app.getPath('userData'));
  const reports = createAgentReportHandlers({
    projectLinks,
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
    tools: createTools({ askRenderer: asker.ask, buildReport: reports.build, findRouteCommits: createRouteCommitsFinder({ projectLinks }) }),
    version: app.getVersion(),
    onChange: (next) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('main:agent-server:status', next);
    }
  });

  ipcMain.handle('renderer:agent-server:status', () => controller.status());
  ipcMain.handle('renderer:agent-server:set-enabled', (event, { enabled } = {}) => controller.setEnabled(enabled === true));
  ipcMain.handle('renderer:agent-server:set-port', (event, { port } = {}) => controller.setPort(Number(port)));
  ipcMain.handle('renderer:agent-server:regenerate-token', () => controller.regenerateToken());
  // Only the main window holds the requests; an answer from any other page is not taken as Routejay's.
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
module.exports.createRouteCommitsFinder = createRouteCommitsFinder;
