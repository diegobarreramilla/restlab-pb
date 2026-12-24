import { headerValue } from 'utils/response-headers';
import { splitCodeLocations } from 'utils/server-logs';

/**
 * Finds, in what a failing server already gave us (its logs or its answer), the one line that says what went
 * wrong and the first place of the user's own code it points to. Everything is local, and a line that is not
 * clearly an error is never offered as the cause.
 */

const MAX_BODY_LENGTH = 200000;
const MAX_CAUSE_LENGTH = 400;

// "java.lang.IllegalStateException: no stock", "TypeError: x is not a function", "sqlalchemy.exc.OperationalError: ..."
const EXCEPTION = /(?:^|[\s\]"])((?:[A-Za-z_][\w$]*[.\\])*(?:[A-Za-z_][\w$]*)?(?:Error|Exception|Failure|Panic))(?: \[[\w-]+\])?(?::\s+(\S.*))?$/;
const CAUSED_BY = /^\s*Caused by:\s*(\S.*)$/;
const PANIC = /(?:^|\s)((?:panic|fatal error|PHP Fatal error|PHP Parse error):\s+\S.*)$/;
const LOGGED_ERROR = /\b(?:ERROR|FATAL|CRITICAL|SEVERE)\b|"level":\s*"(?:error|fatal|critical)"/;
const STACK_FRAME = /^\s+at\s|^\s+File "/;
const PYTHON_FRAME = /^\s*File "/;
const PYTHON_TRACEBACK = /^\s*Traceback \(most recent call last\)/;

// Frames of the language and of common frameworks: the user's own code is what helps.
const LIBRARY_FRAME = /^\s*at\s+(?:[\w.$@-]+\/+)*(?:async\s+)?(?:javax?|jakarta|jdk|sun|com\.sun|kotlin|kotlinx|scala|org\.(?:springframework|apache|hibernate|postgresql|eclipse|h2|jboss|junit)|com\.(?:zaxxer|fasterxml|mysql)|io\.(?:netty|undertow|micrometer|quarkus)|reactor|Microsoft|System)[.$]/;
const LIBRARY_PATH = /node_modules|site-packages|dist-packages|[\\/]lib[\\/]python\d|[\\/]usr[\\/]local[\\/]go[\\/]|[\\/]pkg[\\/]mod[\\/]|[\\/]vendor[\\/]/;

const shorten = (text) => (text.length > MAX_CAUSE_LENGTH ? `${text.slice(0, MAX_CAUSE_LENGTH)}…` : text);

const locationIn = (line) => {
  if (LIBRARY_FRAME.test(line) || LIBRARY_PATH.test(line)) return null;
  return splitCodeLocations(line).find((part) => part.location)?.location || null;
};

const firstLocation = (lines) => {
  for (const line of lines) {
    const location = locationIn(line);
    if (location) return location;
  }
  return null;
};

const exceptionIn = (line) => {
  if (STACK_FRAME.test(line)) return null;
  const match = EXCEPTION.exec(line);
  if (!match) return null;
  // A bare name inside a sentence ("retrying after TimeoutError") is not the exception itself, and neither is
  // the word "Error" alone, which many error pages have as their title.
  if (!match[2] && (match.index > 0 || /^(Error|Exception|Failure|Panic)$/.test(match[1]))) return null;
  return match[2] ? `${match[1]}: ${match[2].trim()}` : match[1];
};

/** The cause in a list of text lines, as `{ text, location }`, or null when no line is clearly an error. */
export const findCause = (lines) => {
  // Java and others end with the root: the last "Caused by" of the first trace is what really failed.
  let causedBy = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (CAUSED_BY.test(lines[index])) causedBy = index;
    else if (causedBy >= 0 && !/^\s/.test(lines[index])) break;
  }
  if (causedBy >= 0) {
    return {
      text: shorten(CAUSED_BY.exec(lines[causedBy])[1].trim()),
      location: firstLocation(lines.slice(causedBy + 1)) || firstLocation(lines)
    };
  }

  // Python writes the trace first, the deepest frame last, and the exception after it.
  const traceback = lines.findIndex((line) => PYTHON_TRACEBACK.test(line));
  if (traceback >= 0) {
    const end = lines.findIndex((line, index) => index > traceback && exceptionIn(line.trim()));
    if (end > 0) {
      const frames = lines.slice(traceback, end).filter((line) => PYTHON_FRAME.test(line)).reverse();
      return { text: shorten(exceptionIn(lines[end].trim())), location: firstLocation(frames) };
    }
  }

  const exception = lines.findIndex((line) => exceptionIn(line));
  if (exception >= 0) {
    return { text: shorten(exceptionIn(lines[exception])), location: firstLocation(lines.slice(exception)) };
  }

  const panic = lines.findIndex((line) => PANIC.test(line));
  if (panic >= 0) {
    return { text: shorten(PANIC.exec(lines[panic])[1].trim()), location: firstLocation(lines.slice(panic)) };
  }

  const logged = lines.findIndex((line) => LOGGED_ERROR.test(line));
  return logged >= 0 ? { text: shorten(lines[logged].trim()), location: firstLocation(lines.slice(logged)) } : null;
};

/** The cause in the server logs of a send: in the lines that name this request when they say it, else in all of them. */
export const findCauseInLogs = (serverLogs) => {
  const lines = serverLogs?.lines || [];
  const own = serverLogs?.matchedCount > 0 ? lines.filter((line) => line.matched) : [];
  return (own.length > 0 && findCause(own.map((line) => line.text))) || findCause(lines.map((line) => line.text));
};

const ENTITIES = { lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', amp: '&' };
const decodeEntities = (text) => text
  .replace(/&#(\d{1,6});/g, (whole, code) => (Number(code) <= 0x10ffff ? String.fromCodePoint(Number(code)) : whole))
  .replace(/&#x([\da-f]{1,5});/gi, (whole, code) => String.fromCodePoint(parseInt(code, 16)))
  .replace(/&(lt|gt|quot|apos|nbsp|amp);/g, (whole, name) => ENTITIES[name]);

// Error pages write one frame per <br>, <p>, <li> or line.
const htmlToLines = (html) => decodeEntities(
  html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(?:br|\/p|\/li|\/div|\/h\d|\/pre|\/title|\/tr)\b[^<>]*>/gi, '\n')
    .replace(/<[^<>]*>/g, '')
).split(/\r?\n/);

const STACK_FIELDS = ['trace', 'stack', 'stackTrace', 'stacktrace', 'traceback', 'exception', 'exceptionMessage', 'details'];

const stackOf = (data) => {
  const holders = [data, data.error, Array.isArray(data.errors) ? data.errors[0] : data.errors].filter((value) => value && typeof value === 'object');
  for (const holder of holders) {
    for (const field of STACK_FIELDS) {
      const value = holder[field];
      if (typeof value === 'string' && value) return value.split(/\r?\n/);
      if (Array.isArray(value) && value.length > 0 && value.every((line) => typeof line === 'string')) return value;
    }
  }
  return null;
};

const parseBody = (data) => {
  if (typeof data !== 'string' || !/^\s*[{[]/.test(data)) return data;
  try {
    return JSON.parse(data);
  } catch (error) {
    return data;
  }
};

/** The cause in the answer itself, for servers that send their stack trace while in development. */
export const findCauseInBody = (data) => {
  if (typeof data === 'string' && data.length > MAX_BODY_LENGTH) return null;
  const body = parseBody(data);
  if (body && typeof body === 'object') {
    const stack = stackOf(body);
    return stack ? findCause(stack) : null;
  }
  if (typeof body !== 'string' || !body) return null;
  return findCause(/<\/?[a-z][^<>]*>/i.test(body) ? htmlToLines(body) : body.split(/\r?\n/));
};

const ID_HEADERS = ['x-request-id', 'x-correlation-id', 'x-trace-id', 'x-amzn-requestid', 'x-amzn-trace-id', 'cf-ray', 'x-vercel-id'];
const ID_FIELDS = ['requestId', 'request_id', 'traceId', 'trace_id', 'correlationId', 'correlation_id'];

/** The id the server gave this request, which its team can look up, as `{ name, value }`. */
export const findRequestId = ({ headers, data } = {}) => {
  for (const name of ID_HEADERS) {
    const value = headerValue(headers, name);
    if (value) return { name, value: String(value) };
  }
  const trace = /^[\da-f]{2}-([\da-f]{32})-/.exec(headerValue(headers, 'traceparent') || '');
  if (trace) return { name: 'trace', value: trace[1] };

  const body = typeof data === 'string' && data.length > MAX_BODY_LENGTH ? null : parseBody(data);
  if (!body || typeof body !== 'object') return null;
  const field = ID_FIELDS.find((name) => ['string', 'number'].includes(typeof body[name]) && body[name] !== '');
  return field ? { name: field, value: String(body[field]).slice(0, 200) } : null;
};

/** The port of this computer a URL points to, or null when it points somewhere else. */
export const localPortOf = (url) => {
  try {
    const { protocol, hostname, port } = new URL(url);
    if (!/^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\]|0\.0\.0\.0)$/i.test(hostname)) return null;
    return Number(port) || (protocol === 'https:' ? 443 : 80);
  } catch (error) {
    return null;
  }
};
