import express from 'express';
import cors from 'cors';
import net from 'net';
import { randomUUID } from 'crypto';
import { buildRouteMap, countRouteResponses, findRouteResponses } from './route-table';
import { buildRequestContext, evaluateResponseCandidates } from './rule-matcher';

/**
 * The server that answers with simulated responses. It knows nothing about the app or the command line: each
 * one gives it the responses and is told about every request through `onRequest`. It only listens on this
 * machine and never calls another one.
 */

const HOST = '127.0.0.1';
const BODY_LIMIT = '10mb';
const MAX_AVAILABLE_ROUTES = 50;
const FORCE_CLOSE_MS = 3000;
const DEFAULT_CORS_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'];
const UNSUPPORTED_HEADERS = ['transfer-encoding', 'content-length', 'content-encoding', 'connection'];
const CONTENT_TYPES = {
  json: 'application/json',
  xml: 'application/xml',
  text: 'text/plain',
  html: 'text/html'
};

const DEFAULT_TEXTS = {
  noRoute: () => 'No mock response found',
  noRouteHint: () => 'Create a mock response for this route',
  noRuleMatch: () => 'No matching mock response',
  noRuleMatchHint: () => 'Add or adjust mock response rules for this route',
  bodyNotValidJson: ({ detail }) => `The body of the request is not valid JSON: ${detail}`,
  bodyNotRead: ({ detail }) => `The body of the request could not be read: ${detail}`,
  responseFailed: () => 'The mock response could not be sent',
  corsPreflight: () => 'CORS preflight',
  automaticOptions: () => 'Automatic OPTIONS response'
};

const isLoopbackHost = (hostname) => {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return host === 'localhost' || host.endsWith('.localhost') || host === '::1' || /^127(\.\d{1,3}){3}$/.test(host);
};

// Only pages served from this machine (a front end in development on localhost) may read the simulated
// responses from a browser; with `*`, any website the user visits could read them while the server runs.
const allowedCorsOrigin = (origin) => {
  if (!/^https?:\/\//i.test(origin || '')) {
    return false;
  }
  try {
    return isLoopbackHost(new URL(origin).hostname) ? origin : false;
  } catch {
    return false;
  }
};

// Connect probe, not bind. On macOS, bind(127.0.0.1) can succeed while another
// process already holds *:port (e.g. OrbStack), so a bind check falsely reports free.
const isPortFree = (port) => new Promise((resolve) => {
  const socket = net.connect({ port, host: HOST });
  let settled = false;
  const finish = (free) => {
    if (settled) {
      return;
    }
    settled = true;
    socket.removeAllListeners();
    socket.destroy();
    resolve(free);
  };

  socket.setTimeout(250);
  socket.once('connect', () => finish(false));
  socket.once('timeout', () => finish(false));
  socket.once('error', () => finish(true));
});

const normalizePath = (requestPath) => {
  const path = requestPath || '/';
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
};

const isCorsPreflight = (headers) => Boolean(headers.origin) && Boolean(headers['access-control-request-method']);

const listen = (app, port) => new Promise((resolve, reject) => {
  const httpServer = app.listen(port, HOST, () => resolve(httpServer));
  httpServer.once('error', reject);
});

const close = (httpServer) => new Promise((resolve) => {
  const forceClose = setTimeout(() => httpServer.closeAllConnections(), FORCE_CLOSE_MS);
  httpServer.close(() => {
    clearTimeout(forceClose);
    resolve();
  });
});

const writeResponse = (res, { status, headers, body }) => {
  for (const header of headers) {
    if (header.name && header.value && !UNSUPPORTED_HEADERS.includes(header.name.toLowerCase())) {
      res.setHeader(header.name, header.value);
    }
  }

  if (!res.getHeader('content-type')) {
    res.setHeader('content-type', CONTENT_TYPES[body.type] || CONTENT_TYPES.text);
  }

  // After a 1xx the client keeps waiting for the real answer.
  if (status < 200) {
    throw new RangeError(`Invalid status code: ${status}`);
  }

  if (status === 204) {
    res.status(204).end();
  } else {
    res.status(status).send(body.content);
  }
};

const createMockServer = ({ responses = [], delay = 0, texts = {}, isSensitiveName, onRequest = () => {} } = {}) => {
  const say = { ...DEFAULT_TEXTS, ...texts };
  let routeMap = buildRouteMap(responses);
  let httpServer = null;

  const availableRoutes = () => Array.from(routeMap.keys()).sort().slice(0, MAX_AVAILABLE_ROUTES);

  const report = ({ req, path, startTime }, details) => {
    onRequest({
      uid: randomUUID(),
      timestamp: new Date().toISOString(),
      method: req.method,
      path,
      matched: false,
      matchedMockResponseName: null,
      matchedSourceFile: null,
      matchedResponseUid: null,
      matchTrace: null,
      error: null,
      delay: 0,
      duration: Date.now() - startTime,
      ...details
    });
  };

  const answerOptions = (call, res, matchTrace) => {
    report(call, {
      matched: true,
      matchedMockResponseName: isCorsPreflight(call.req.headers) ? say.corsPreflight() : say.automaticOptions(),
      matchTrace,
      statusCode: 204
    });
    res.status(204).set('Content-Length', '0').end();
  };

  const answerNotFound = (call, res, { error, hint, matchTrace }) => {
    report(call, { matchTrace, statusCode: 404 });
    res.status(404).json({ error, method: call.req.method, path: call.path, hint, availableRoutes: availableRoutes() });
  };

  const answerWith = (call, res, selected, matchTrace) => {
    const matched = {
      matched: true,
      matchedMockResponseName: selected.responseName,
      matchedSourceFile: selected.sourceFile,
      matchedResponseUid: selected.responseUid || null,
      matchTrace,
      delay
    };

    try {
      writeResponse(res, selected.response);
    } catch (err) {
      const error = err.message || say.responseFailed();
      report(call, { ...matched, statusCode: 500, error });

      if (!res.headersSent) {
        res.status(500).json({ error });
      } else if (!res.writableEnded) {
        res.destroy();
      }
      return;
    }

    report(call, { ...matched, statusCode: selected.response.status });
  };

  const handleRequest = (req, res) => {
    const call = { req, path: normalizePath(req.path), startTime: Date.now() };
    const method = req.method.toUpperCase();
    const routeKey = `${method} ${call.path}`;
    const candidates = findRouteResponses(routeMap, method, call.path);

    if (!candidates) {
      if (method === 'OPTIONS') {
        answerOptions(call, res, null);
        return;
      }

      answerNotFound(call, res, {
        error: say.noRoute(),
        hint: say.noRouteHint(),
        matchTrace: { routeKey, failureReason: 'no_route', candidates: [], availableRoutes: availableRoutes() }
      });
      return;
    }

    const { selected, trace } = evaluateResponseCandidates(candidates, buildRequestContext(req), { isSensitiveName });
    const matchTrace = { ...trace, routeKey };

    if (!selected) {
      if (method === 'OPTIONS') {
        answerOptions(call, res, { ...matchTrace, failureReason: null });
        return;
      }

      answerNotFound(call, res, { error: say.noRuleMatch(), hint: say.noRuleMatchHint(), matchTrace });
      return;
    }

    if (delay > 0) {
      setTimeout(() => {
        if (!res.destroyed) answerWith(call, res, selected, matchTrace);
      }, delay);
    } else {
      answerWith(call, res, selected, matchTrace);
    }
  };

  // Without this, Express answers a body it cannot read with an HTML page that shows an internal trace.
   
  const handleUnreadableBody = (err, req, res, next) => {
    const call = { req, path: normalizePath(req.path), startTime: Date.now() };
    const statusCode = err.status || err.statusCode || 500;
    const describe = err.type === 'entity.parse.failed' ? say.bodyNotValidJson : say.bodyNotRead;
    const error = describe({ detail: err.message });

    report(call, { statusCode, error });
    res.status(statusCode).json({ error, method: req.method, path: call.path });
  };

  const buildApp = () => {
    const app = express();
    app.disable('x-powered-by');
    // With an ETag, Express would answer 304 to a browser that asks again, instead of the simulated status.
    app.disable('etag');
    app.use(cors((req, callback) => callback(null, {
      origin: allowedCorsOrigin(req.headers.origin),
      methods: req.headers['access-control-request-method'] || DEFAULT_CORS_METHODS,
      preflightContinue: true
    })));
    app.use(express.json({ type: ['json', '+json'], limit: BODY_LIMIT, strict: false }));
    app.use(express.text({ type: '*/*', limit: BODY_LIMIT }));
    app.use(handleRequest);
    app.use(handleUnreadableBody);
    return app;
  };

  return {
    async start(port) {
      httpServer = await listen(buildApp(), port);
      return httpServer.address().port;
    },

    async stop() {
      const running = httpServer;
      httpServer = null;
      if (running) {
        await close(running);
      }
    },

    setResponses(nextResponses) {
      routeMap = buildRouteMap(nextResponses);
    },

    counts: () => ({ routeCount: routeMap.size, exampleCount: countRouteResponses(routeMap) }),

    routes: () => Array.from(routeMap.keys()).sort()
  };
};

export { createMockServer, allowedCorsOrigin, isPortFree };
