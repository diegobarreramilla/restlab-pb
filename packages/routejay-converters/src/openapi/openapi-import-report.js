import { BODY_TYPE_HANDLERS } from './openapi-common';

/**
 * What an OpenAPI 3 import could not carry over, in the `{ path, severity, message }` shape the Postman
 * and Insomnia imports already report. Everything here is still imported; each issue says what was
 * left out or chosen, so nothing is lost without the user being told.
 */

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];
const SUPPORTED_HTTP_SCHEMES = ['basic', 'bearer', 'digest'];

const label = (method, path) => `${method.toUpperCase()} ${path}`;
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Whether a server URL names its own host (`https://x`, `{scheme}://x`, `//x`) instead of a path on the spec's host. */
export const isAbsoluteServerUrl = (url) => /^([a-z][a-z\d+.-]*:|\{[^}]+\}:)?\/\//i.test(url) || /^\{[^}]+\}/.test(url);
const isRelativeServerUrl = (url) => typeof url === 'string' && !isAbsoluteServerUrl(url);

const operationsOf = (spec) => Object.entries(spec?.paths || {}).flatMap(([path, pathItem]) =>
  METHODS.filter((method) => pathItem?.[method]).map((method) => ({ method, path, pathItem, operation: pathItem[method] })));

/** How many operations a description declares, which is what an import report counts against. */
export const countOperations = (spec) => operationsOf(spec).length;

const schemeSupport = (scheme) => {
  if (!scheme || typeof scheme !== 'object') return 'unknown';
  if (scheme.type === 'http') return SUPPORTED_HTTP_SCHEMES.includes(String(scheme.scheme).toLowerCase()) ? 'supported' : `http ${scheme.scheme}`;
  if (scheme.type === 'apiKey' || scheme.type === 'oauth2') return 'supported';
  return scheme.type;
};

/**
 * @param {object} spec the description with its references resolved
 * @param {object} context `servers`: the top-level servers as the import used them (relative ones already
 *   resolved when the source URL was known)
 */
export const findOpenApiImportIssues = (spec, { servers = [], authPlacement } = {}) => {
  const issues = [];
  const warn = (path, message) => issues.push({ path, severity: 'warning', message });

  servers.filter((server) => isRelativeServerUrl(server?.url)).forEach((server) => {
    warn('Servers', `Server "${server.url}" is relative to wherever the description is hosted; set baseUrl in the environment to the full address`);
  });

  const schemes = spec.components?.securitySchemes || {};
  const alternatives = new Map();
  const unsupportedUses = new Map();
  let callbacks = 0;
  let cookieConflicts = 0;

  for (const { method, path, pathItem, operation } of operationsOf(spec)) {
    const content = operation.requestBody?.content;
    if (content && typeof content === 'object') {
      const types = Object.keys(content);
      const imported = types[0];
      if (types.length > 1) {
        warn(label(method, path), `Body accepted as ${types.join(', ')}; imported as ${imported}`);
      }
      if (imported && !BODY_TYPE_HANDLERS.some((handler) => handler.match(imported.toLowerCase()))) {
        warn(label(method, path), `Body type ${imported} has no equivalent; the request was imported without a body`);
      }
    }

    const ownServers = operation.servers || pathItem.servers;
    if (Array.isArray(ownServers) && ownServers.length > 1) {
      warn(label(method, path), `Has ${ownServers.length} servers; imported with the first one, ${ownServers[0]?.url}`);
    }

    const security = operation.security || spec.security || [];
    if (security.length > 1) {
      const names = security.map((requirement) => Object.keys(requirement || {}).join(' + ') || 'no authentication');
      const key = names.join(' | ');
      alternatives.set(key, { names, count: (alternatives.get(key)?.count || 0) + 1 });
    }
    // Only the first requirement is imported, so only its schemes leave a request without auth.
    Object.keys(security[0] || {}).forEach((name) => {
      const support = schemeSupport(schemes[name]);
      if (support !== 'supported') unsupportedUses.set(name, { support, count: (unsupportedUses.get(name)?.count || 0) + 1 });
    });

    // A cookie API key placed on the collection is sent as the whole Cookie header, which replaces the one
    // this request builds from its cookie parameters.
    const firstScheme = schemes[Object.keys(security[0] || {})[0]];
    const hasCookieParams = [...(pathItem.parameters || []), ...(operation.parameters || [])].some((param) => param?.in === 'cookie');
    if (authPlacement === 'collection' && firstScheme?.type === 'apiKey' && firstScheme.in === 'cookie' && hasCookieParams) {
      cookieConflicts++;
    }

    if (operation.callbacks && Object.keys(operation.callbacks).length) callbacks++;
  }

  alternatives.forEach(({ names, count }) => {
    warn('Authentication', `${plural(count, 'operation')} ${count === 1 ? 'accepts' : 'accept'} ${names.join(' or ')}; imported with ${names[0]}`);
  });
  unsupportedUses.forEach(({ support, count }, name) => {
    warn('Authentication', `Security scheme "${name}" (${support}) has no equivalent; set the auth of the ${plural(count, 'request')} that use it by hand`);
  });
  if (cookieConflicts) {
    warn('Authentication', `${plural(cookieConflicts, 'operation')} take cookie parameters and the collection sends its API key as a cookie; the key replaces their Cookie header, so put the auth on the requests or add the key to that header`);
  }
  if (callbacks) {
    warn('Callbacks', `Callbacks are requests the server sends, not ones a client makes; the ones in ${plural(callbacks, 'operation')} were not imported`);
  }
  const webhooks = Object.keys(spec.webhooks || {});
  if (webhooks.length) {
    warn('Webhooks', `${plural(webhooks.length, 'webhook')} (${webhooks.join(', ')}) were not imported: the server sends them, a client does not`);
  }

  return issues;
};
