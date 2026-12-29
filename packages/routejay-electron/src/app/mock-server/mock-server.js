const http = require('http');
const https = require('https');
const { BrowserWindow } = require('electron');
const { createMockServer, buildRouteMap, isPortFree } = require('@routejay/io');
const { readMockResponses, countsOf } = require('./mock-response-routes');
const { isSensitiveName } = require('../../utils/redaction');
const { APP_NAME } = require('../../branding');
const { t } = require('../../i18n');

/**
 * The simulated servers of the app: which ones run, on which port, and what the window is told about them.
 * The server itself, shared with the CLI, is in @routejay/io (mock-server).
 */

const DEFAULT_GATEWAY_PORT = 4000;
const MAX_LOG_ENTRIES = 500;
const LOG_FLUSH_MS = 300;
const LOCALHOST_IPV4 = '127.0.0.1';

// Read when they are said, so that they follow the language of the app.
const SERVER_TEXTS = {
  noRoute: () => t('ERRORS.NO_MOCK_RESPONSE_FOUND'),
  noRouteHint: () => t('MOCK_SERVER.NO_ROUTE_HINT'),
  noRuleMatch: () => t('ERRORS.NO_MATCHING_MOCK_RESPONSE'),
  noRuleMatchHint: () => t('MOCK_SERVER.NO_RULE_MATCH_HINT'),
  bodyNotValidJson: ({ detail }) => t('MOCK_SERVER.BODY_NOT_VALID_JSON', { detail }),
  bodyNotRead: ({ detail }) => t('MOCK_SERVER.BODY_NOT_READ', { detail }),
  responseFailed: () => t('MOCK_SERVER.RESPONSE_FAILED'),
  corsPreflight: () => t('MOCK_SERVER.CORS_PREFLIGHT'),
  automaticOptions: () => t('MOCK_SERVER.AUTOMATIC_OPTIONS')
};

const runningServers = new Map();
const pendingLogBroadcasts = new Map();
let logFlushTimer = null;
let _mainWindow = null;

const setMainWindow = (mainWindow) => {
  _mainWindow = mainWindow;
};

const resolveMockServerLocation = (mockServerUid, location = {}) => {
  const running = runningServers.get(mockServerUid);
  if (running) {
    return {
      mockServerUid,
      sourceType: running.sourceType || 'collection',
      collectionPath: running.collectionPath,
      workspacePath: running.workspacePath
    };
  }

  return {
    mockServerUid,
    sourceType: location.sourceType,
    collectionPath: location.collectionPath,
    workspacePath: location.workspacePath
  };
};

const getRouteCounts = (mockServerUid, location = {}) => {
  const running = runningServers.get(mockServerUid);
  if (running) {
    return running.server.counts();
  }

  if (!mockServerUid || !location.workspacePath) {
    return { routeCount: 0, exampleCount: 0 };
  }

  try {
    return countsOf(buildRouteMap(readMockResponses({ mockServerUid, workspacePath: location.workspacePath })));
  } catch (err) {
    console.warn(`[MockServer] Could not count routes for ${mockServerUid}: ${err.message}`);
    return { routeCount: 0, exampleCount: 0 };
  }
};

const getUsedPorts = () => new Set(Array.from(runningServers.values(), ({ port }) => port));

const isPortUsedByMockServer = (port, mockServerUid = null) => (
  Array.from(runningServers.entries()).some(([uid, running]) => running.port === port && uid !== mockServerUid)
);

const checkPortAvailable = async (port, { mockServerUid = null, additionalUsedPorts = [] } = {}) => {
  const normalizedPort = Number(port);

  if (!normalizedPort || normalizedPort < 1 || normalizedPort > 65535) {
    return { available: false, reason: 'invalid' };
  }

  if (isPortUsedByMockServer(normalizedPort, mockServerUid)) {
    return { available: false, reason: 'routejay' };
  }

  if (additionalUsedPorts.some((usedPort) => Number(usedPort) === normalizedPort)) {
    return { available: false, reason: 'routejay-config' };
  }

  // Editing/saving settings for a running mock: the connect probe would see our own listener.
  if (mockServerUid && runningServers.get(mockServerUid)?.port === normalizedPort) {
    return { available: true, reason: null };
  }

  if (!(await isPortFree(normalizedPort))) {
    return { available: false, reason: 'system' };
  }

  return { available: true, reason: null };
};

const assertIsolatedPortAvailable = async (requestedPort, mockServerUid) => {
  const port = Number(requestedPort) || DEFAULT_GATEWAY_PORT;
  const result = await checkPortAvailable(port, { mockServerUid });

  if (!result.available) {
    if (result.reason === 'routejay' || result.reason === 'routejay-config') {
      throw new Error(t('ERRORS.PORT_IS_ALREADY_USED_BY_ANOTHER_MOCK_SERVER', { port, APP_NAME }));
    }

    if (result.reason === 'system') {
      throw new Error(t('ERRORS.PORT_IS_ALREADY_IN_USE_ON_THIS_SYSTEM', { port }));
    }

    throw new Error(t('ERRORS.PORT_IS_NOT_AVAILABLE', { port }));
  }

  return port;
};

const suggestPort = async (startPort = DEFAULT_GATEWAY_PORT, { additionalUsedPorts = [] } = {}) => {
  const used = getUsedPorts();
  for (const port of additionalUsedPorts) {
    const normalizedPort = Number(port);
    if (normalizedPort >= 1 && normalizedPort <= 65535) {
      used.add(normalizedPort);
    }
  }

  let port = Number(startPort) || DEFAULT_GATEWAY_PORT;

  while (used.has(port) || !(await isPortFree(port))) {
    port += 1;
    if (port > 65535) {
      throw new Error(t('ERRORS.NO_AVAILABLE_PORTS_FOUND_FOR_THE_MOCK_SERVER'));
    }
  }

  return port;
};

const emit = (channel, data) => {
  const windows = BrowserWindow.getAllWindows().filter((win) => !win.isDestroyed());
  const targetWindow = windows.find((win) => win === _mainWindow) || windows[0];

  if (targetWindow && !targetWindow.isDestroyed()) {
    targetWindow.webContents.send(channel, data);
  }
};

const emitStatusChanged = (mockServerUid, status) => {
  emit('main:mock-server-status-changed', { mockServerUid, ...status });
};

const flushLogBroadcasts = () => {
  logFlushTimer = null;

  for (const [mockServerUid, entries] of pendingLogBroadcasts) {
    if (!entries.length) {
      continue;
    }

    emit('main:mock-server-request-log-batch', {
      mockServerUid,
      entries: [...entries]
    });
  }

  pendingLogBroadcasts.clear();
};

const scheduleLogFlush = () => {
  if (logFlushTimer) {
    return;
  }

  logFlushTimer = setTimeout(flushLogBroadcasts, LOG_FLUSH_MS);
};

const queueLogBroadcast = (mockServerUid, entry) => {
  const pending = pendingLogBroadcasts.get(mockServerUid) || [];
  pending.push(entry);
  pendingLogBroadcasts.set(mockServerUid, pending);
  scheduleLogFlush();
};

const recordRequest = (mockServerUid, entry) => {
  const running = runningServers.get(mockServerUid);
  if (!running) {
    return;
  }

  running.requestLog.push(entry);
  if (running.requestLog.length > MAX_LOG_ENTRIES) {
    running.requestLog.shift();
  }

  queueLogBroadcast(mockServerUid, entry);
};

const tryMockRequest = ({ url, method = 'GET', headers = {}, body = null }) => new Promise((resolve, reject) => {
  let parsedUrl;

  try {
    parsedUrl = new URL(url);
  } catch (err) {
    reject(new Error(t('ERRORS.INVALID_TRY_URL')));
    return;
  }

  const transport = parsedUrl.protocol === 'https:' ? https : http;
  const payload = body === null || body === undefined
    ? null
    : (typeof body === 'string' ? body : JSON.stringify(body));
  const requestHeaders = { ...headers };

  if (payload && !requestHeaders['Content-Length'] && !requestHeaders['content-length']) {
    requestHeaders['Content-Length'] = Buffer.byteLength(payload);
  }

  const req = transport.request({
    hostname: parsedUrl.hostname === 'localhost' ? LOCALHOST_IPV4 : parsedUrl.hostname,
    port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
    path: `${parsedUrl.pathname}${parsedUrl.search}`,
    method: method.toUpperCase(),
    headers: requestHeaders,
    timeout: 30000
  }, (res) => {
    const chunks = [];

    res.on('data', (chunk) => chunks.push(chunk));
    res.on('end', () => {
      resolve({
        status: res.statusCode,
        statusText: res.statusMessage,
        headers: res.headers,
        body: Buffer.concat(chunks).toString('utf8'),
        url
      });
    });
  });

  req.on('error', reject);
  req.on('timeout', () => req.destroy(new Error(t('MOCK_SERVER.TRY_TIMED_OUT'))));

  if (payload) {
    req.write(payload);
  }

  req.end();
});

const start = async ({
  mockServerUid,
  serverName,
  sourceType = 'collection',
  collectionPath,
  collectionName,
  workspacePath,
  port = DEFAULT_GATEWAY_PORT,
  globalDelay = 0
}) => {
  if (!mockServerUid) {
    throw new Error(t('ERRORS.MOCK_SERVER_ID_IS_REQUIRED'));
  }

  if (runningServers.has(mockServerUid)) {
    await stop(mockServerUid);
  }

  const server = createMockServer({
    responses: readMockResponses({ mockServerUid, workspacePath }),
    delay: globalDelay,
    texts: SERVER_TEXTS,
    isSensitiveName,
    onRequest: (entry) => recordRequest(mockServerUid, entry)
  });
  const resolvedPort = await assertIsolatedPortAvailable(port, mockServerUid);

  try {
    await server.start(resolvedPort);
  } catch (err) {
    throw err.code === 'EADDRINUSE'
      ? new Error(t('ERRORS.PORT_IS_ALREADY_IN_USE_CHOOSE_A_DIFFERENT', { port: resolvedPort }))
      : err;
  }

  const baseUrl = `http://localhost:${resolvedPort}`;

  runningServers.set(mockServerUid, {
    mockServerUid,
    sourceType,
    collectionPath,
    workspacePath,
    collectionName: serverName || collectionName,
    port: resolvedPort,
    baseUrl,
    globalDelay,
    requestLog: [],
    server
  });

  const counts = server.counts();
  emitStatusChanged(mockServerUid, { status: 'running', port: resolvedPort, baseUrl, ...counts, globalDelay });

  return { port: resolvedPort, baseUrl, ...counts };
};

const stop = async (mockServerUid) => {
  const running = runningServers.get(mockServerUid);
  if (!running) return;

  emitStatusChanged(mockServerUid, {
    status: 'stopping',
    port: running.port,
    baseUrl: running.baseUrl,
    routeCount: 0,
    exampleCount: 0,
    globalDelay: 0
  });

  await running.server.stop();
  runningServers.delete(mockServerUid);

  emitStatusChanged(mockServerUid, {
    status: 'stopped',
    port: null,
    baseUrl: null,
    routeCount: 0,
    exampleCount: 0,
    globalDelay: 0
  });
};

const stopAll = async () => {
  const uids = Array.from(runningServers.keys());
  await Promise.all(uids.map((uid) => stop(uid)));
};

const getStatus = (mockServerUid, location = {}) => {
  const running = runningServers.get(mockServerUid);

  return {
    status: running ? 'running' : 'stopped',
    port: running?.port ?? null,
    baseUrl: running?.baseUrl ?? null,
    ...getRouteCounts(mockServerUid, location),
    globalDelay: running?.globalDelay ?? 0
  };
};

const refreshRoutes = async (mockServerUid, location = {}) => {
  const resolvedLocation = resolveMockServerLocation(mockServerUid, location);
  const responses = readMockResponses(resolvedLocation);
  const running = runningServers.get(mockServerUid);

  if (running) {
    running.server.setResponses(responses);
  }

  return countsOf(buildRouteMap(responses));
};

// Whoever asks for the log gets all of it, so the entries still waiting to be broadcast are in it already.
const getLog = (mockServerUid) => {
  pendingLogBroadcasts.delete(mockServerUid);
  return runningServers.get(mockServerUid)?.requestLog || [];
};

const clearLog = (mockServerUid) => {
  pendingLogBroadcasts.delete(mockServerUid);
  const running = runningServers.get(mockServerUid);
  if (running) running.requestLog = [];
};

const getRunningMockServerUids = () => Array.from(runningServers.keys());

module.exports = {
  setMainWindow,
  start,
  stop,
  stopAll,
  getStatus,
  refreshRoutes,
  getLog,
  clearLog,
  suggestPort,
  checkPortAvailable,
  getRunningMockServerUids,
  tryMockRequest
};
