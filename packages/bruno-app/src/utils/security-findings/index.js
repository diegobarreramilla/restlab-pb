import { findCredentialKindsInText } from '@usebruno/common';
import { headerValue } from 'utils/response-headers';

const MAX_BODY_CHARS = 100000;

// Every pattern is bounded and excludes its own delimiters, so a long hostile body stays linear.
// A stack trace is told by its frames (Node, Java, Python), never by a bare `Error:` message.
const STACK_TRACE = new RegExp([
  /\bat\s+[^\n()]{1,200}\([^\n()]{1,300}:\d+:\d+\)/.source,
  /\bat\s+(?:file:\/\/)?\/[^\s()]{1,300}:\d+:\d+/.source,
  /\bat\s+[\w$.<>]{1,200}\([\w$.-]{1,200}\.(?:java|kt|scala):\d+\)/.source,
  /Traceback \(most recent call last\)/.source
].join('|'));
const INTERNAL_PATH = /(?:^|[\s"'(=])(?:\/[\w.-]{1,100}){2,30}\.(?:js|mjs|cjs|ts|tsx|py|java|rb|php|go|cs)\b/m;
const SQL_ERROR = /SQLSTATE\[|\b(?:sqlite|postgres(?:ql)?|mysql|mariadb|ora-\d{5}|mongo(?:db|server)?)\b.{0,80}\b(?:error|exception|syntax)\b|\b(?:syntax error|unclosed quotation mark)\b.{0,80}\b(?:select|insert|update|delete|from|where)\b/i;

const VERSION = /\/\s*v?\d|\d+\.\d+/;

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
 * Finds evidence a server leaks in one response it already sent: nothing new is requested. Returns the kinds
 * of leak only, never response values, because they are shown next to data that may contain credentials.
 */
export const findPassiveSecurityFindings = ({ headers, body } = {}) => {
  const text = bodyText(body);
  const findings = [];

  if (STACK_TRACE.test(text)) findings.push('stack-trace');
  if (INTERNAL_PATH.test(text)) findings.push('internal-path');
  if (SQL_ERROR.test(text)) findings.push('sql-error');
  if (findCredentialKindsInText(text).length) findings.push('secret-in-response');

  // A version looks like `nginx/1.27`, `PHP/8` or `ASP.NET 4.0`; a name with a digit (`AmazonS3`) is not one.
  if ([headerValue(headers, 'server'), headerValue(headers, 'x-powered-by')].some((value) => value && VERSION.test(value))) {
    findings.push('server-version');
  }

  if (headerValue(headers, 'access-control-allow-origin') === '*' && /^true$/i.test(headerValue(headers, 'access-control-allow-credentials') || '')) {
    findings.push('cors-credentials-wildcard');
  }

  return findings;
};
