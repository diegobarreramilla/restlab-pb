import { buildRoutes, findRoute } from 'utils/openapi-routes';
import { explainRequestFailure } from 'utils/request-failures';
import { visibleServerLogLines } from 'utils/server-logs';

const enabledHeaders = (headers) => (Array.isArray(headers) ? headers.filter((header) => header.enabled) : []);

const bodyOf = (request) => {
  const mode = request?.body?.mode;
  if (!mode || mode === 'none') return '';
  return request.body[mode] ?? '';
};

const responseOf = (response) => {
  if (!response) return null;
  if (response.error) return { error: String(response.error) };
  return { status: response.status, statusText: response.statusText, durationMs: response.duration, headers: response.headers, body: response.data };
};

/**
 * What the main process needs to write the package for the user's agent, taken from the last send of a
 * request. Values are as they were sent, secrets included: the main process redacts them, so nothing here
 * is shown or copied as it is. A request that never left (an invalid URL, say) is described as written.
 */
export const collectAgentReportInput = ({ item, collection, projectRoutes }) => {
  const written = item.draft?.request || item.request || {};
  const sent = item.requestSent;
  const method = sent?.method || written.method;
  const url = sent?.url || written.url;
  const response = item.response;

  const failure = response
    ? explainRequestFailure({
        error: typeof response.error === 'string' ? response.error : undefined,
        status: response.error ? undefined : response.status,
        headers: response.headers,
        method
      })
    : null;

  const serverLogs = item.serverLogs?.status === 'done' ? item.serverLogs : null;
  const onlyThisRequest = serverLogs?.matchedCount > 0;
  const route = projectRoutes?.spec ? findRoute(buildRoutes(projectRoutes.spec, 'project'), url || '', method) : null;

  return {
    collectionName: collection.name,
    requestName: item.name,
    hasUnsavedChanges: Boolean(item.draft),
    request: sent
      ? { method, url, headers: sent.headers, body: sent.data }
      : { method, url, headers: enabledHeaders(written.headers), body: bodyOf(written), sent: false },
    response: responseOf(response),
    failureKind: failure?.kind || null,
    serverLogs: serverLogs
      ? { lines: visibleServerLogLines(serverLogs, onlyThisRequest), onlyThisRequest, truncated: serverLogs.truncated, error: serverLogs.error }
      : null,
    route: route ? { method: route.method, path: route.path, location: route.location || null } : null
  };
};

/** A file name for the package, from the request's name. */
export const agentReportFileName = (item) => `${String(item?.name || 'request').trim() || 'request'}.md`;
