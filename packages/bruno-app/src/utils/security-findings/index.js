import { findCredentialKindsInText } from '@usebruno/common';

export const MAX_BODY_CHARS = 100000;

// Every pattern is bounded and excludes its own delimiters, so a long hostile body stays linear: an earlier
// `at [^\n]+\([^\n]+:\d+:\d+\)` took 85 s on 30 000 characters of `at x (`.
// A stack trace is told by its frames (Node, Java, Python), never by a bare `Error:` message.
const STACK_TRACE = new RegExp([
  /\bat\s+[^\n()]{1,200}\([^\n()]{1,300}:\d+:\d+\)/.source,
  /\bat\s+(?:file:\/\/)?\/[^\s()]{1,300}:\d+:\d+/.source,
  /\bat\s+[\w$.<>]{1,200}\([\w$.-]{1,200}\.(?:java|kt|scala):\d+\)/.source,
  /Traceback \(most recent call last\)/.source
].join('|'));
const INTERNAL_PATH = /(?:^|[\s"'(=])(?:\/[\w.-]{1,100}){2,30}\.(?:js|mjs|cjs|ts|tsx|py|java|rb|php|go|cs)\b/m;
const SQL_ERROR = /SQLSTATE\[|\b(?:sqlite|postgres(?:ql)?|mysql|mariadb|ora-\d{5}|mongo(?:db|server)?)\b.{0,80}\b(?:error|exception|syntax)\b|\b(?:syntax error|unclosed quotation mark)\b.{0,80}\b(?:select|insert|update|delete|from|where)\b/i;

const headerValue = (headers, name) => {
  if (!headers || typeof headers !== 'object') return '';
  const entries = Array.isArray(headers) ? headers.map((header) => [header?.name, header?.value]) : Object.entries(headers);
  const found = entries.find(([key]) => typeof key === 'string' && key.toLowerCase() === name);
  return found ? String(found[1] ?? '') : '';
};

// A JSON response is stored already parsed, and its error message is as telling as a plain-text one.
const bodyText = (body) => {
  if (typeof body === 'string') return body.slice(0, MAX_BODY_CHARS);
  if (!body || typeof body !== 'object') return '';
  try {
    return (JSON.stringify(body) || '').slice(0, MAX_BODY_CHARS);
  } catch (error) {
    return '';
  }
};

/**
 * Finds evidence a server leaks in one response it already sent: nothing new is requested. Findings hold no
 * response values, because they are shown next to data that may contain credentials.
 */
export const findPassiveSecurityFindings = ({ headers, body } = {}) => {
  const text = bodyText(body);
  const findings = [];

  if (STACK_TRACE.test(text)) findings.push({ kind: 'stack-trace', source: 'body' });
  if (INTERNAL_PATH.test(text)) findings.push({ kind: 'internal-path', source: 'body' });
  if (SQL_ERROR.test(text)) findings.push({ kind: 'sql-error', source: 'body' });
  if (findCredentialKindsInText(text).length) findings.push({ kind: 'secret-in-response', source: 'body' });

  const server = headerValue(headers, 'server');
  const poweredBy = headerValue(headers, 'x-powered-by');
  if (/\d/.test(server) || /\d/.test(poweredBy)) findings.push({ kind: 'server-version', source: 'headers' });

  const allowOrigin = headerValue(headers, 'access-control-allow-origin').trim();
  const allowCredentials = headerValue(headers, 'access-control-allow-credentials').trim();
  if (allowOrigin === '*' && /^true$/i.test(allowCredentials)) findings.push({ kind: 'cors-credentials-wildcard', source: 'headers' });

  return findings;
};
