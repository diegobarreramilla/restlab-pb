const { REDACTED_VALUE, buildRedactionPolicy, redactUrl, redactJsonBodyString, redactFreeText, scrubSecretValues } = require('../../ipc/ai/context');

/**
 * The package a user hands to their own coding agent when a request needs a look: the request as it was
 * sent, the response, what went wrong, what the server logged and where the route lives in the code. It is
 * written in English for the agent, whatever the language of the app, and goes through the same redaction
 * as the AI features, always at its strictest: the user pastes it somewhere RestLab does not control.
 */

const REQUEST_BODY_MAX_CHARS = 4000;
const RESPONSE_BODY_MAX_CHARS = 8000;
const SERVER_LINES_MAX = 200;
const TEXT_MAX_CHARS = 2000;

// The default policy redacts everything the AI settings can redact. The response keeps its values (unlike
// the AI's shape-only view), because an agent needs the error message to diagnose; secrets in it still go.
const POLICY = buildRedactionPolicy(null);

const text = (value, max = TEXT_MAX_CHARS) => (typeof value === 'string' ? value.slice(0, max) : '');

const capped = (value, max) => (value.length > max ? { value: `${value.slice(0, max)}…`, truncated: true } : { value, truncated: false });

const stringifyBody = (body) => {
  if (body === undefined || body === null || body === '') return '';
  if (typeof body === 'string') return body;
  try {
    return JSON.stringify(body, null, 2);
  } catch (error) {
    return '';
  }
};

// Headers arrive as `{ name: value }` (what was sent or received) or as a list of `{ name, value }`.
const headerEntries = (headers) => {
  if (Array.isArray(headers)) {
    return headers.filter((header) => header && typeof header.name === 'string').map((header) => [header.name, header.value]);
  }
  if (headers && typeof headers === 'object') return Object.entries(headers);
  return [];
};

const redactHeaderValue = (name, value) => {
  const shown = Array.isArray(value) ? value.join(', ') : String(value ?? '');
  return POLICY.isSensitiveHeader(name) ? REDACTED_VALUE : scrubSecretValues(text(shown));
};

const formatHeaders = (headers) => {
  const entries = headerEntries(headers);
  if (!entries.length) return [];
  return ['Headers:', ...entries.map(([name, value]) => `  ${name}: ${redactHeaderValue(name, value)}`)];
};

const fence = (content, language = '') => ['```' + language, content.replace(/```/g, '`\u200b``'), '```'];

const formatBody = (body, max) => {
  const raw = stringifyBody(body);
  if (!raw.trim()) return [];
  const { value, truncated } = capped(redactJsonBodyString(raw, POLICY), max);
  const looksJson = /^\s*[[{]/.test(value);
  return ['Body:', ...fence(value, looksJson ? 'json' : ''), ...(truncated ? [`(cut at ${max} characters)`] : [])];
};

const formatRequest = (request) => {
  const method = text(request?.method, 16).toUpperCase() || 'GET';
  const url = redactUrl(text(request?.url), POLICY);
  return [
    '## Request',
    request?.sent === false ? '(As written in the request; it was never sent.)' : null,
    `${method} ${url}`,
    ...formatHeaders(request?.headers),
    ...formatBody(request?.body, REQUEST_BODY_MAX_CHARS)
  ];
};

const formatResponse = (response) => {
  if (!response) return [];
  if (response.error) {
    return ['## Response', `No response. ${redactFreeText(text(response.error), POLICY)}`];
  }
  const status = [response.status, text(response.statusText, 200)].filter((part) => part !== undefined && part !== null && part !== '').join(' ');
  const timing = typeof response.durationMs === 'number' ? ` · ${Math.round(response.durationMs)} ms` : '';
  return [
    '## Response',
    `${status || 'Unknown status'}${timing}`,
    ...formatHeaders(response.headers),
    ...formatBody(response.body, RESPONSE_BODY_MAX_CHARS)
  ];
};

const formatFailure = (failureKind) => {
  if (typeof failureKind !== 'string' || !/^[a-z0-9-]{1,60}$/.test(failureKind)) return [];
  return ['## What RestLab saw', `Failure kind: ${failureKind}`];
};

const formatTime = (time) => (typeof time === 'number' && Number.isFinite(time) ? `${new Date(time).toISOString()} ` : '');

const formatServerLogs = (serverLogs) => {
  if (!serverLogs || !Array.isArray(serverLogs.lines)) return [];
  if (serverLogs.error) return ['## Server log', `The server log could not be read (${text(serverLogs.error, 60)}).`];
  const lines = serverLogs.lines.slice(-SERVER_LINES_MAX);
  const how = serverLogs.onlyThisRequest
    ? 'Only the lines that mention this request\'s X-Request-Id.'
    : 'Lines the server wrote while this request was being answered; other requests answered at the same time may appear too.';
  if (!lines.length) return ['## Server log', `${how} The server wrote nothing.`];
  const body = lines.map((line) => `${formatTime(line?.time)}${redactFreeText(text(line?.text, 4000), POLICY)}`).join('\n');
  const cut = serverLogs.lines.length > lines.length || serverLogs.truncated;
  return ['## Server log', how, ...fence(body), ...(cut ? ['(Older lines left out.)'] : [])];
};

const formatCode = (route, lastCommit) => {
  if (!route || typeof route.path !== 'string') return [];
  const where = typeof route.location === 'string' && route.location ? ` is declared at ${text(route.location, 500)}` : ' is described in the project';
  const lines = ['## Code', `Route ${text(route.method, 16).toUpperCase()} ${text(route.path, 500)}${where}.`];
  if (lastCommit) {
    lines.push(`Last commit that touched that file: ${lastCommit.hash.slice(0, 10)} "${scrubSecretValues(text(lastCommit.message, 300))}" by ${text(lastCommit.author, 200)}, ${text(lastCommit.date, 40)}.`);
  }
  return lines;
};

const countHidden = (report) => report.split(REDACTED_VALUE).length - 1;

/** The package as Markdown, and how many places had something hidden. */
const buildAgentReport = (input = {}, { lastCommit = null } = {}) => {
  const title = [text(input.collectionName, 200), text(input.requestName, 200)].filter(Boolean).join(' / ');
  const lines = [
    `# Request to look at${title ? `: ${title}` : ''}`,
    input.hasUnsavedChanges ? 'The request has unsaved changes; this is what was sent, not what is on disk.' : null,
    '',
    ...formatRequest(input.request),
    '',
    ...formatResponse(input.response),
    '',
    ...formatFailure(input.failureKind),
    '',
    ...formatServerLogs(input.serverLogs),
    '',
    ...formatCode(input.route, lastCommit)
  ];
  const body = lines
    .filter((line) => line !== null)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trimEnd();
  // Counted before the closing note, whose own placeholder hides nothing.
  return { text: `${body}\n\n---\nCollected by RestLab. Secret values are shown as ${REDACTED_VALUE}.`, hidden: countHidden(body) };
};

/** `src/users.js:42` → the file and the line, or null for anything else. */
const parseLocation = (location) => {
  const match = typeof location === 'string' ? /^(.+):(\d+)$/.exec(location) : null;
  return match ? { file: match[1], line: Number(match[2]) } : null;
};

module.exports = { buildAgentReport, parseLocation, SERVER_LINES_MAX, RESPONSE_BODY_MAX_CHARS };
