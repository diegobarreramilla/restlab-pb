import { parseMultipartText } from '../har/har-to-routejay';
import { readFetch } from './read-fetch';

const METHODS = 'GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS';
const ADDRESS = '(?:https?:\\/\\/|\\/)\\S*';

// Written by the client on every request, or true only of the connection it was copied from
const isConnectionHeader = (name) => /^(:|sec-)/i.test(name) || /^(host|connection|content-length|accept-encoding|transfer-encoding|keep-alive|proxy-connection|te|priority|upgrade-insecure-requests)$/i.test(name);

const isLocalHost = (host) => /^(localhost|127\.|0\.0\.0\.0|\[::1\]|10\.|192\.168\.)/i.test(host) || /:(?!443$)\d+$/.test(host);

const headerOf = (headers, name) => headers.find((header) => header.name.toLowerCase() === name)?.value;

const readHttpMessage = (text) => {
  const [head, ...rest] = text.trimStart().split(/\r?\n\r?\n/);
  const [requestLine, ...lines] = head.split(/\r?\n/);
  const match = new RegExp(`^(${METHODS})\\s+(${ADDRESS})(\\s+HTTP\\/[\\d.]+)?\\s*$`).exec(requestLine);
  if (!match) return null;
  const headerLines = lines.filter((line) => line.trim());
  const headers = headerLines.map((line) => /^(:?[^\s:]+):\s?(.*)$/.exec(line)).filter(Boolean).map(([, name, value]) => ({ name, value: value.trim() }));
  // Text that is not headers under the first line: a note, or a log
  if (headers.length !== headerLines.length) return null;

  const [, method, address] = match;
  const host = headerOf(headers, 'host') || headerOf(headers, ':authority');
  const url = address.startsWith('/') && host ? `${isLocalHost(host) ? 'http' : 'https'}://${host}${address}` : address;
  return { url, method, headers, data: rest.join('\n\n').trimEnd() };
};

const parseJson = (text) => {
  if (!/^\s*\{/.test(text)) return null;
  try {
    return JSON.parse(text);
  } catch (error) {
    return null;
  }
};

const readHarEntry = (json) => {
  const entry = json?.log ? (json.log.entries?.length === 1 ? json.log.entries[0] : null) : json;
  const request = entry?.request;
  if (typeof request?.url !== 'string' || typeof request.method !== 'string' || !Array.isArray(request.headers)) return null;
  const { postData } = request;
  return {
    url: request.url,
    method: request.method,
    headers: request.headers.filter((header) => header?.name).map(({ name, value }) => ({ name: String(name), value: String(value ?? '') })),
    data: typeof postData?.text === 'string' ? postData.text : ''
  };
};

const isMethod = (value) => typeof value === 'string' && new RegExp(`^(${METHODS})$`, 'i').test(value);
const isAddress = (value) => typeof value === 'string' && new RegExp(`^${ADDRESS}$`).test(value);

/** One line of a structured log: `{"method":"GET","path":"/users"}`, or the same under `req` or `http`. */
const readJsonLog = (json) => {
  for (const node of [json, json?.req, json?.request, json?.http, json?.httpRequest]) {
    const method = [node?.method, node?.requestMethod, node?.verb].find(isMethod);
    const url = [node?.url, node?.requestUrl, node?.uri, node?.path].find(isAddress);
    if (method && url) return { url, method, headers: [], data: '' };
  }
  return null;
};

const LOG_LINES = [
  // nginx, Apache, uvicorn, Django: "GET /users?page=1 HTTP/1.1"
  new RegExp(`"(${METHODS})\\s+(${ADDRESS})\\s+HTTP\\/[\\d.]+"`),
  // morgan and many frameworks: GET /users 200 12 ms
  new RegExp(`(?:^|[\\s\\]])(${METHODS})\\s+(${ADDRESS})\\s+(?:HTTP\\/[\\d.]+\\s+)?[1-5]\\d\\d(?=\\s|$)`)
];

const readLogLine = (text) => {
  const line = text.trim();
  if (/[\r\n]/.test(line)) return null;

  const plain = line.replace(/\u001b\[[\d;]*m/g, '');
  const match = LOG_LINES.map((pattern) => pattern.exec(plain)).find(Boolean);
  return match ? { url: match[2], method: match[1], headers: [], data: '' } : null;
};

const withFormFields = (request) => {
  const contentType = headerOf(request.headers, 'content-type') || '';
  if (!/multipart\/form-data/i.test(contentType)) return request;
  const data = parseMultipartText(request.data, contentType).map(({ name, value, fileName }) => ({
    name,
    type: fileName ? 'file' : 'text',
    // The file itself is not in the text
    value: fileName ? '' : value,
    enabled: true
  }));
  // The boundary is written again with each request
  return { ...request, data, headers: request.headers.filter(({ name }) => name.toLowerCase() !== 'content-type').concat({ name: 'Content-Type', value: 'multipart/form-data' }) };
};

/**
 * The request in a text copied from somewhere else: a `fetch` call, a raw HTTP message, an entry of a browser
 * recording or a line of a server's log. Null for any other text, which must then be pasted as it is.
 */
export const readPastedRequest = (text) => {
  if (typeof text !== 'string' || text.length > 5_000_000) return null;
  const json = parseJson(text);
  const request = json ? readHarEntry(json) || readJsonLog(json) : readFetch(text) || readHttpMessage(text) || readLogLine(text);
  if (!request) return null;
  return withFormFields({ ...request, method: request.method.toUpperCase(), headers: request.headers.filter(({ name }) => !isConnectionHeader(name)) });
};
