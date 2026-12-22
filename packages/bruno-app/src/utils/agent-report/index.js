import { buildRoutes, findRoute } from 'utils/openapi-routes';
import { getEffectiveActiveEnvironmentUid } from 'utils/collections';
import { explainRequestFailure } from 'utils/request-failures';
import { visibleServerLogLines } from 'utils/server-logs';
import { headerValue } from 'utils/response-headers';
import { callIpc } from 'utils/common/ipc';

// Enough text for the main process to find secrets in and cut at a few thousand characters, without
// copying a response of many megabytes across.
const RESPONSE_BODY_MAX_CHARS = 100000;
const TEXT_CONTENT_TYPE = /json|xml|text|javascript|html|graphql|yaml|csv|x-www-form-urlencoded/i;

const enabledHeaders = (headers) => (Array.isArray(headers) ? headers.filter((header) => header.enabled) : []);

// Form rows become `{ name: value }`, so the main process can hide a field by its name.
const formFields = (rows) => Object.fromEntries((Array.isArray(rows) ? rows : [])
  .filter((row) => row.enabled)
  .map((row) => [row.name, row.type === 'file' ? '[file]' : row.value]));

const parsedOrRaw = (value) => {
  try {
    return JSON.parse(value);
  } catch (error) {
    return value;
  }
};

const bodyOf = (request) => {
  const mode = request.body?.mode;
  if (!mode || mode === 'none') return '';
  if (mode === 'formUrlEncoded' || mode === 'multipartForm') return formFields(request.body[mode]);
  if (mode === 'graphql') {
    const { query, variables } = request.body.graphql || {};
    return { query, variables: variables ? parsedOrRaw(variables) : undefined };
  }
  return request.body[mode] ?? '';
};

const responseBodyOf = (response) => {
  const contentType = headerValue(response.headers, 'content-type');
  if (contentType && !TEXT_CONTENT_TYPE.test(contentType)) {
    return { bodyNote: `binary content, ${contentType}${typeof response.size === 'number' ? `, ${response.size} bytes` : ''}` };
  }
  const body = typeof response.data === 'string' || response.data === undefined ? response.data : JSON.stringify(response.data);
  return { body: typeof body === 'string' && body.length > RESPONSE_BODY_MAX_CHARS ? body.slice(0, RESPONSE_BODY_MAX_CHARS) : body };
};

const responseOf = (response) => {
  if (!response) return null;
  if (response.error) return { error: String(response.error) };
  return { status: response.status, statusText: response.statusText, durationMs: response.duration, headers: response.headers, ...responseBodyOf(response) };
};

/**
 * What the main process needs to write the package for the user's agent, taken from the last send of an
 * HTTP or GraphQL request. Values are as they were sent, secrets included: the main process redacts them,
 * so nothing here is shown or copied as it is. A request that never left (an invalid URL, say) is
 * described as written, even when an earlier send of it did leave.
 */
export const collectAgentReportInput = ({ item, collection, projectRoutes }) => {
  const written = item.draft?.request || item.request || {};
  const sent = item.requestSent && item.requestSentUid === item.requestUid ? item.requestSent : null;
  const method = sent?.method || written.method;
  const url = sent?.url || written.url;
  const response = item.response;

  const failure = response
    ? explainRequestFailure({
        error: typeof response.error === 'string' ? response.error : undefined,
        status: response.error ? undefined : response.status,
        headers: response.headers,
        method,
        hasUnresolvedVariables: item.unresolvedVariables?.length > 0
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

const variablesOf = (variables) => (Array.isArray(variables) ? variables : [])
  .filter((variable) => variable.enabled !== false && typeof variable.value === 'string' && variable.value)
  .map(({ name, value, secret }) => ({ name, value, secret: Boolean(secret) }));

/**
 * The variables whose values may have been sent under any name: those of the active collection and
 * global environments, and the collection's `.env` file. The main process keeps the ones that are
 * secret, by flag or by name, and hides their values wherever they appear.
 */
export const collectVariables = ({ collection, globalEnvironments }) => {
  const environment = (collection.environments || []).find((env) => env.uid === getEffectiveActiveEnvironmentUid(collection));
  const globalEnvironment = (globalEnvironments?.globalEnvironments || []).find((env) => env.uid === globalEnvironments.activeGlobalEnvironmentUid);
  const dotEnv = Object.entries(collection.processEnvVariables || {}).map(([name, value]) => ({ name, value }));
  return [...variablesOf(environment?.variables), ...variablesOf(globalEnvironment?.variables), ...variablesOf(dotEnv)];
};

/**
 * Everything the main process needs to write the package of one request: shared by «Copy for agent» and the
 * local MCP server's `get_last_failure`, so both describe a request the same way.
 */
export const collectAgentReportRequest = async ({ item, collection, globalEnvironments }) => {
  const projectRoutes = await callIpc('renderer:project-routes:get', { collectionPath: collection.pathname }).catch(() => null);
  return {
    collectionPath: collection.pathname,
    input: collectAgentReportInput({ item, collection, projectRoutes }),
    variables: collectVariables({ collection, globalEnvironments })
  };
};
