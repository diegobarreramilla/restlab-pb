import { sanitizeName } from '@routejay/common/utils';
import { buildImportedItemsBreakdown, hydrateSeqInCollection, transformItemsInCollection, uuid, validateSchema } from '../common';
import { SecretVault } from './har-secrets';

const ENVIRONMENT_NAME = 'Recorded';
const MAX_NAME_LENGTH = 100;

// What a browser loads to draw a page. Chrome says what each entry is; Firefox and proxies only give the response's type.
const PAGE_RESOURCE_TYPES = ['image', 'stylesheet', 'script', 'font', 'media', 'manifest', 'ping', 'preflight', 'texttrack', 'cspviolationreport', 'websocket'];
const PAGE_MIME_TYPES = /^(image|font|audio|video)\/|^text\/(css|javascript)|javascript|ecmascript|font-|application\/wasm|manifest\+json/i;
const PAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|map|woff2?|ttf|otf|eot|mp4|webm|mp3|wasm|webmanifest)$/i;

// The browser or the HTTP client writes these on every request, so a copy only gets in the way.
const CLIENT_HEADERS = new Set([
  'host', 'connection', 'content-length', 'accept-encoding', 'accept-language', 'user-agent', 'origin', 'referer',
  'cache-control', 'pragma', 'priority', 'dnt', 'te', 'upgrade-insecure-requests', 'if-none-match', 'if-modified-since',
  'keep-alive', 'transfer-encoding', 'proxy-connection', 'proxy-authorization', 'alt-used', 'x-client-data'
]);
const isClientHeader = (name) => name.startsWith(':') || name.startsWith('sec-') || CLIENT_HEADERS.has(name);

// Parameters that change on every call only to get past a cache
const CACHE_BUSTERS = new Set(['_', '_t', 'cb', 'cachebuster', 'ts', 'timestamp']);

const listOf = (value) => (Array.isArray(value) ? value.filter((entry) => entry && typeof entry === 'object') : []);

const decode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch (error) {
    return text;
  }
};

const parseUrl = (text) => {
  try {
    return new URL(text);
  } catch (error) {
    return null;
  }
};

export const isHar = (data) => Array.isArray(data?.log?.entries) && data.log.entries.every((entry) => entry === null || typeof entry === 'object');

const headerValue = (headers, name) => listOf(headers).find((header) => String(header.name).toLowerCase() === name)?.value;

const mimeTypeOf = (request) => String(request.postData?.mimeType || headerValue(request.headers, 'content-type') || '').split(';')[0].trim().toLowerCase();

const isHtmlPage = (entry) =>
  String(entry.request.method).toUpperCase() === 'GET'
  && (entry._resourceType === 'document' || (!entry._resourceType && /^text\/html/i.test(entry.response?.content?.mimeType || '')));

const isPageResource = (entry, url) => {
  const method = String(entry.request.method).toUpperCase();
  if (method === 'OPTIONS' || method === 'CONNECT') return true;
  const type = String(entry._resourceType || '').toLowerCase();
  if (type === 'xhr' || type === 'fetch') return false;
  if (PAGE_RESOURCE_TYPES.includes(type)) return true;
  if (method !== 'GET') return false;
  return PAGE_MIME_TYPES.test(entry.response?.content?.mimeType || '') || PAGE_EXTENSIONS.test(url.pathname);
};

const splitQuery = (search) => search.replace(/^\?/, '').split('&').filter(Boolean).map((pair) => {
  const index = pair.indexOf('=');
  return index === -1 ? { name: pair, value: '', bare: true } : { name: pair.slice(0, index), value: pair.slice(index + 1) };
});

const bodyText = (postData) => {
  if (!postData) return '';
  if (typeof postData.text === 'string' && postData.text) return postData.text;
  return listOf(postData.params).map(({ name, value, fileName }) => `${name}=${fileName ? '' : (value ?? '')}`).join('&');
};

const repeatKey = ({ entry, url }) => {
  const query = splitQuery(url.search).filter(({ name }) => !CACHE_BUSTERS.has(name.toLowerCase())).map(({ name, value }) => `${name}=${value}`).sort().join('&');
  return [String(entry.request.method).toUpperCase(), url.host, url.pathname, query, bodyText(entry.request.postData)].join('\n');
};

/** Laid out to be read, unless that would change it: JavaScript cannot hold every number an API sends. */
const prettyJson = (text) => {
  try {
    const parsed = JSON.parse(text);
    return JSON.stringify(parsed) === text.replace(/("(?:[^"\\]|\\.)*")|\s+/g, '$1') ? JSON.stringify(parsed, null, 2) : text;
  } catch (error) {
    return text;
  }
};

export const parseMultipartText = (text, contentType) => {
  const boundary = /boundary="?([^";]+)"?/i.exec(contentType || '')?.[1] || /^--(\S+)/.exec(text)?.[1];
  if (!boundary) return [];
  return text.split(`--${boundary}`).slice(1, -1).map((part) => {
    const [head, ...rest] = part.replace(/^\r?\n/, '').split(/\r?\n\r?\n/);
    return {
      name: /[;\s]name="([^"]*)"/i.exec(head)?.[1] || '',
      fileName: /filename="([^"]*)"/i.exec(head)?.[1],
      contentType: /content-type:\s*([^\r\n]+)/i.exec(head)?.[1],
      value: rest.join('\n\n').replace(/\r?\n$/, '')
    };
  }).filter(({ name }) => name);
};

const readGraphql = (text) => {
  try {
    const parsed = JSON.parse(text);
    return typeof parsed?.query === 'string' && /^\s*(#[^\n]*\n\s*)*(query|mutation|subscription|fragment|\{)/.test(parsed.query) ? parsed : null;
  } catch (error) {
    return null;
  }
};

const emptyBody = () => ({ mode: 'none', json: null, text: null, xml: null, formUrlEncoded: [], multipartForm: [] });

const convertBody = (request, { vault, host, warn }) => {
  const body = emptyBody();
  const { postData } = request;
  if (!postData) return { body };
  const mimeType = mimeTypeOf(request);
  const text = typeof postData.text === 'string' ? postData.text : '';
  const params = listOf(postData.params);

  if (mimeType === 'multipart/form-data') {
    const parts = params.length ? params : parseMultipartText(text, postData.mimeType || headerValue(request.headers, 'content-type'));
    body.mode = 'multipartForm';
    body.multipartForm = parts.map((part) => {
      const isFile = Boolean(part.fileName);
      if (isFile) warn('HAR_FILE_NOT_RECORDED', { name: part.fileName }, `The file "${part.fileName}" is not in the recording: choose it again in the form.`);
      return {
        uid: uuid(),
        type: isFile ? 'file' : 'text',
        name: String(part.name ?? ''),
        value: isFile ? [] : vault.field(part.name, String(part.value ?? ''), host),
        contentType: part.contentType || null,
        enabled: true
      };
    });
    return { body };
  }

  if (mimeType === 'application/x-www-form-urlencoded') {
    const fields = text ? [...new URLSearchParams(text)] : params.map(({ name, value }) => [decode(String(name ?? '')), decode(String(value ?? ''))]);
    body.mode = 'formUrlEncoded';
    body.formUrlEncoded = fields.map(([name, value]) => ({ uid: uuid(), name, value: vault.field(name, value, host), enabled: true }));
    return { body };
  }

  if (!text) return { body };

  if (/\u0000/.test(text) || /^(image|audio|video|application\/octet-stream)/.test(mimeType)) {
    warn('HAR_BINARY_BODY', {}, 'The body is a binary file, which a recording does not keep: choose the file again.');
    return { body };
  }

  const graphql = readGraphql(text);
  if (graphql) {
    body.mode = 'graphql';
    body.graphql = {
      query: vault.graphql(graphql.query, host),
      variables: graphql.variables ? vault.json(JSON.stringify(graphql.variables, null, 2), host) : ''
    };
    return { body, isGraphql: true, operationName: typeof graphql.operationName === 'string' ? graphql.operationName : '' };
  }

  if (/json/.test(mimeType) || (!mimeType && /^\s*[{[]/.test(text))) {
    body.mode = 'json';
    body.json = vault.json(prettyJson(text), host);
  } else if (/xml/.test(mimeType)) {
    body.mode = 'xml';
    body.xml = vault.xml(text, host);
  } else {
    body.mode = 'text';
    body.text = vault.plain(text, host);
  }
  return { body };
};

const readBasic = (value) => {
  try {
    const decoded = atob(value.trim());
    const index = decoded.indexOf(':');
    return index === -1 ? null : { username: decoded.slice(0, index), password: decoded.slice(index + 1) };
  } catch (error) {
    return null;
  }
};

const convertAuth = (request, url, { vault, host }) => {
  const none = { mode: 'none', basic: null, bearer: null, digest: null };
  const value = String(headerValue(request.headers, 'authorization') ?? '');
  const [, scheme = '', credentials = ''] = /^(\S+)\s+([\s\S]+)$/.exec(value) || [];
  if (/^bearer$/i.test(scheme)) return { auth: { ...none, mode: 'bearer', bearer: { token: vault.variable('token', credentials.trim(), host) } }, handled: true };

  const basic = /^basic$/i.test(scheme) ? readBasic(credentials) : (!value && url.username ? { username: decode(url.username), password: decode(url.password) } : null);
  if (basic) {
    vault.variable('password', credentials, host);
    return { auth: { ...none, mode: 'basic', basic: { username: basic.username, password: basic.password ? vault.variable('password', basic.password, host) : '' } }, handled: true };
  }
  return { auth: none, handled: false };
};

const convertHeaders = (request, body, authHandled, { vault, host }) => {
  const headers = [];
  let hasCookie = false;
  listOf(request.headers).forEach(({ name: rawName, value: rawValue }) => {
    const name = String(rawName ?? '');
    const lowerCase = name.toLowerCase();
    const value = String(rawValue ?? '');
    if (!name || isClientHeader(lowerCase)) return;
    if (lowerCase === 'authorization' && authHandled) return;
    if (lowerCase === 'accept' && (value === '*/*' || value.includes('text/html'))) return;
    // The boundary is made again for each request
    if (lowerCase === 'content-type' && ['multipartForm', 'formUrlEncoded'].includes(body.mode)) return;
    if (lowerCase === 'cookie') {
      hasCookie = true;
      return;
    }
    headers.push({ uid: uuid(), name, value: vault.header(name, value, host), description: '', enabled: true });
  });
  // Firefox lists the cookies apart, and every one of them may be the session
  const cookies = listOf(request.cookies);
  if (hasCookie || cookies.length) {
    const header = String(headerValue(request.headers, 'cookie') ?? '');
    cookies.forEach((cookie) => vault.cookie(cookie.name, String(cookie.value ?? ''), host));
    header.split(/;\s*/).forEach((pair) => vault.cookie(pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1), host));
    headers.push({ uid: uuid(), name: 'Cookie', value: vault.variable('cookie', header, host), description: '', enabled: true });
  }
  return headers;
};

const convertPath = (pathname, { vault, host }) => pathname.split('/').map((segment) => {
  const replaced = vault.field('', decode(segment), host);
  return replaced === decode(segment) ? segment : replaced;
}).join('/');

const uniqueName = (wanted, taken) => {
  const base = (wanted.length > MAX_NAME_LENGTH ? `${wanted.slice(0, MAX_NAME_LENGTH - 1).trim()}…` : wanted) || 'Request';
  const fileNameOf = (name) => sanitizeName(name).toLowerCase();
  let name = base;
  for (let counter = 2; taken.has(fileNameOf(name)); counter++) name = `${base} (${counter})`;
  taken.add(fileNameOf(name));
  return name;
};

const convertEntry = ({ entry, url }, { vault, baseVariable, takenNames, warn }) => {
  const { request } = entry;
  const host = url.host;
  const method = String(request.method || 'GET').toUpperCase();
  const context = { vault, host };

  const path = convertPath(url.pathname, context);
  const params = splitQuery(url.search).map(({ name, value, bare }) => {
    const plain = decode(value.replace(/\+/g, ' '));
    const replaced = vault.field(decode(name), plain, host);
    return { name, bare, value: replaced === plain ? value : replaced };
  });
  const query = params.map(({ name, value, bare }) => (bare ? name : `${name}=${value}`)).join('&');

  const { body, isGraphql, operationName } = convertBody(request, { ...context, warn: (...args) => warn(`${method} ${path}`, ...args) });
  const { auth, handled } = convertAuth(request, url, context);

  return {
    uid: uuid(),
    name: uniqueName(operationName || `${method} ${path.replace(/[{}]/g, '')}`, takenNames),
    type: isGraphql ? 'graphql-request' : 'http-request',
    request: {
      url: `{{${baseVariable}}}${path}${query ? `?${query}` : ''}`,
      method,
      auth,
      headers: convertHeaders(request, body, handled, context),
      params: params.map(({ name, value }) => ({ uid: uuid(), name, value, description: '', type: 'query', enabled: true })),
      body
    },
    // The recorded address is already encoded
    settings: { encodeUrl: false }
  };
};

/** The calls worth keeping, once each, with how many of the rest there were. */
const selectEntries = (har) => {
  const readable = [];
  let pageResources = 0;
  listOf(har.log.entries).forEach((entry) => {
    const url = parseUrl(entry.request?.url);
    if (!url || !/^https?:$/.test(url.protocol) || isPageResource(entry, url)) pageResources += 1;
    else readable.push({ entry, url });
  });

  // A site drawn by its server has only pages, and those are then what was recorded
  const calls = readable.filter(({ entry }) => !isHtmlPage(entry));
  const kept = calls.length ? calls : readable;
  pageResources += readable.length - kept.length;

  const seen = new Set();
  const unique = kept.filter((candidate) => {
    const key = repeatKey(candidate);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { unique, pageResources, repeated: kept.length - unique.length };
};

const nameFromUrl = (url) => url.host.replace(/:/g, '-');

/** The name its collection will have, for showing it before the import. Empty when there is nothing to import. */
export const getHarCollectionName = (har) => {
  const [first] = isHar(har) ? selectEntries(har).unique : [];
  return first ? nameFromUrl(first.url) : '';
};

/**
 * A browser's recording (HAR) as a collection. `issues` carries a code and its values next to the English text, so
 * the app can say it in the user's language.
 */
export const harToRoutejayWithReport = (har) => {
  if (!isHar(har)) throw new Error('Import HAR failed: the file is not a HAR recording');

  const { unique, pageResources, repeated } = selectEntries(har);
  if (!unique.length) throw new Error('Import HAR failed: the recording has no API requests');

  const issues = [];
  const addIssue = (path, code, values, message) => issues.push({ severity: 'warning', path, code, values, message });

  const vault = new SecretVault();
  const byOrigin = new Map();
  unique.forEach((candidate) => {
    const { origin } = candidate.url;
    if (!byOrigin.has(origin)) byOrigin.set(origin, []);
    byOrigin.get(origin).push(candidate);
  });
  const origins = [...byOrigin.keys()];
  const baseVariables = new Map(origins.map((origin, index) => [origin, index === 0 ? 'baseUrl' : `baseUrl_${index + 1}`]));
  baseVariables.forEach((name) => vault.reserve(name));

  const takenFolders = new Set();
  const groups = origins.map((origin) => {
    const takenNames = new Set();
    const items = byOrigin.get(origin).map((candidate) => convertEntry(candidate, { vault, baseVariable: baseVariables.get(origin), takenNames, warn: addIssue }));
    return { origin, items };
  });

  const firstHost = new URL(origins[0]).host;
  const items = groups.length === 1
    ? groups[0].items
    : groups.map(({ origin, items: children }, index) => {
        const name = uniqueName(new URL(origin).host, takenFolders);
        return { uid: uuid(), name, type: 'folder', seq: index + 1, root: { meta: { name } }, items: children };
      });

  // Before the names are read: it can add one
  const sweptItems = vault.sweep(items);
  const secretNames = vault.variableNames;
  const environment = {
    uid: uuid(),
    name: ENVIRONMENT_NAME,
    variables: [
      ...origins.map((origin) => ({ uid: uuid(), name: baseVariables.get(origin), value: origin, type: 'text', enabled: true, secret: false })),
      ...secretNames.map((name) => ({ uid: uuid(), name, value: '', type: 'text', enabled: true, secret: true }))
    ]
  };

  if (secretNames.length) {
    addIssue(ENVIRONMENT_NAME, 'HAR_SECRETS_LEFT_OUT', { names: secretNames.join(', ') }, `Credentials were not imported. Fill in these secret variables of the environment: ${secretNames.join(', ')}.`);
  }
  if (pageResources) addIssue(firstHost, 'HAR_PAGE_RESOURCES', { count: pageResources }, `Left out ${pageResources} page resource(s): images, styles, scripts and pages.`);
  if (repeated) addIssue(firstHost, 'HAR_REPEATED', { count: repeated }, `Left out ${repeated} repeated request(s).`);

  const collection = validateSchema(hydrateSeqInCollection(transformItemsInCollection({
    name: nameFromUrl(unique[0].url),
    uid: uuid(),
    version: '1',
    items: sweptItems,
    environments: [environment]
  })));

  return { collection, issues, totalItems: unique.length, importedItems: unique.length, importedBreakdown: buildImportedItemsBreakdown(collection) };
};

export const harToRoutejay = (har) => harToRoutejayWithReport(har).collection;

export default harToRoutejay;
