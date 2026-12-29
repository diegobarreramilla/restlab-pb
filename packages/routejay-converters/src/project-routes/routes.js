import openApiToRoutejay from '../openapi/openapi-to-routejay.js';
import { withOnlyPaths } from './used-components.js';

/**
 * Turns an OpenAPI or Swagger description into the routes the URL bar can suggest, and works out which of
 * them fit what the user has typed. Each route can give the request the importer would create for it, so
 * choosing one can fill in the method, the path parameters, the headers and the body, not only the path.
 */

const MAX_SUGGESTIONS = 30;
const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];

const segmentsOf = (path) => path.split('/').filter(Boolean);
const isParameter = (segment) => segment.startsWith(':');

// Everything a keystroke needs to compare, worked out once per route instead of once per keystroke.
const indexed = (route) => ({
  ...route,
  match: {
    path: route.path.toLowerCase(),
    segments: segmentsOf(route.path).map((segment) => (isParameter(segment) ? null : segment.toLowerCase())),
    prefix: basePathOf(route.baseUrl).map((segment) => segment.toLowerCase())
  }
});

export const flattenRequests = (items, out = []) => {
  for (const item of items || []) {
    if (item.type === 'folder') flattenRequests(item.items, out);
    else if (item.type === 'http-request' && (item.draft?.request || item.request)?.url) out.push(item);
  }
  return out;
};

// `https://api.test/v1` for OpenAPI 3; for Swagger 2 it is put together from its scheme, host and base path.
const serverOf = (spec) => {
  if (spec.swagger) {
    const basePath = typeof spec.basePath === 'string' ? spec.basePath : '';
    const server = typeof spec.host === 'string' && spec.host ? `${spec.schemes?.[0] || 'https'}://${spec.host}${basePath}` : basePath;
    return server.replace(/\/$/, '');
  }
  const url = spec.servers?.[0]?.url;
  return typeof url === 'string' && !/[\r\n]/.test(url) ? url.replace(/\{([^}]+)\}/g, '{{$1}}').replace(/\/$/, '') : '';
};

// The request the importer would create for one operation. Only that operation and what it uses are handed to the
// importer, so choosing a route costs the same in a description of ten routes as in one of ten thousand. Its
// responses are left out: they only give the examples and scripts of a request, which choosing a route does not fill in.
const importOperation = (spec, rawPath, method) => {
  const pathItem = spec.paths[rawPath];
  const shared = Object.fromEntries(Object.entries(pathItem).filter(([key]) => !METHODS.includes(key.toLowerCase())));
  const { responses, ...operation } = pathItem[method];
  try {
    const collection = openApiToRoutejay(withOnlyPaths(spec, { [rawPath]: { ...shared, [method]: operation } }));
    const request = flattenRequests(collection.items)[0]?.request;
    if (!request) return null;
    // An operation that uses the security of the whole API is imported as "inherit", with the scheme on the collection.
    const inherited = collection.root?.request?.auth;
    const usesInherited = (!request.auth?.mode || request.auth.mode === 'inherit') && inherited?.mode && inherited.mode !== 'none';
    return usesInherited ? { ...request, auth: inherited } : request;
  } catch (error) {
    return null;
  }
};

const routesBySpec = new WeakMap();

/**
 * The routes of one description. Returns an empty list for anything that is not one. Listing them only
 * reads the paths; the request of a route is built when it is first asked for (`route.request`).
 */
export const buildRoutes = (spec, source = '') => {
  const isDescription = spec && typeof spec === 'object' && (spec.openapi || spec.swagger) && spec.paths && typeof spec.paths === 'object';
  if (!isDescription) return [];

  const known = routesBySpec.get(spec);
  if (known && known.source === source) return known.routes;

  const baseUrl = serverOf(spec);
  const routes = [];
  for (const [rawPath, pathItem] of Object.entries(spec.paths)) {
    // No address has a line break, and in a request's file one would end the line it is written in.
    if (!pathItem || typeof pathItem !== 'object' || /[\r\n]/.test(rawPath)) continue;
    const path = (rawPath.startsWith('/') ? rawPath : `/${rawPath}`).replace(/\{([^}/]+)\}/g, ':$1');

    for (const method of METHODS) {
      const operation = pathItem[method];
      if (!operation || typeof operation !== 'object') continue;

      let request;
      // What Routejay wrote from source code, a whole description or one operation, does not know bodies or parameters.
      const isPartial = spec['x-routejay-generated'] === true || operation['x-routejay-generated'] === true;
      const route = indexed({
        method: method.toUpperCase(),
        path,
        name: String(operation.summary || operation.operationId || operation['x-routejay-source'] || '').trim().replace(/\s+/g, ' '),
        baseUrl,
        source,
        ...(typeof operation.tags?.[0] === 'string' ? { tag: operation.tags[0].trim().replace(/\s+/g, ' ') } : {}),
        ...(isPartial ? { isPartial } : {}),
        // Where the code declares it, for a description Routejay wrote from source code (`src/users.js:42`).
        ...(typeof operation['x-routejay-source'] === 'string' ? { location: operation['x-routejay-source'] } : {}),
        // Where the router is mounted could not be found, so the path may lack its start.
        ...(operation['x-routejay-incomplete'] ? { startUnknown: true } : {})
      });
      Object.defineProperty(route, 'request', {
        enumerable: false,
        get() {
          if (request === undefined) request = importOperation(spec, rawPath, method);
          return request;
        }
      });
      routes.push(route);
    }
  }

  routesBySpec.set(spec, { source, routes });
  return routes;
};

/**
 * The route of `routes` that a difference with the project names (`findCodeDrift`). The path of the difference
 * also has what comes before the routes: the server's path, or the start set outside the code.
 */
export const describedRouteOf = (routes, { method, path, location }) => routes
  .filter((each) => each.method === method && each.location === location && (path === each.path || path.endsWith(each.path) || each.path === '/'))
  .sort((a, b) => b.path.length - a.path.length)[0];

/**
 * The routes the requests of a collection already use, so a path typed once is offered again even when
 * there is no description at all. `skipUid` leaves out the request being edited.
 */
export const buildCollectionRoutes = (items, { skipUid, source = '' } = {}) => {
  const seen = new Set();
  const routes = [];
  for (const item of flattenRequests(items)) {
    if (item.uid === skipUid || item.isTransient) continue;
    const request = item.draft?.request || item.request;
    const { path } = splitTypedUrl(request.url);
    if (!path || path === '/') continue;

    const method = String(request.method || 'GET').toUpperCase();
    const key = `${method} ${path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    routes.push(indexed({ method, path, name: item.name || '', baseUrl: '', source, fromCollection: true }));
  }
  return routes;
};

/**
 * Splits what is typed in the URL bar into the part that says where the server is and the path after it:
 * `https://api.test/v1/us` -> base `https://api.test`, path `/v1/us`; `{{host}}/us` -> base `{{host}}`.
 * `path` is null while no path has been started, which is when nothing should be suggested.
 */
export const splitTypedUrl = (text) => {
  const typed = String(text || '');
  const withoutQuery = typed.split(/[?#]/)[0];
  const match = withoutQuery.match(/^((?:[a-z][a-z0-9+.-]*:\/\/)?[^/]*)(\/.*)?$/i);
  if (!match || match[2] === undefined) {
    return { base: withoutQuery, path: null };
  }
  return { base: match[1], path: match[2] };
};

// A route fits when every typed segment equals the route's segment, a parameter segment standing for any
// value, and the last typed segment only needs to be the start of the route's. `offset` is how many
// segments of the route come before what was typed: `/users` also finds `/api/v1/users/:id`.
const fitsAt = (routeSegments, typedSegments, endsWithSlash, offset) => {
  const remaining = routeSegments.length - offset;
  if (typedSegments.length > remaining) return false;
  // A trailing slash asks for something deeper than what is typed.
  if (endsWithSlash && typedSegments.length === remaining) return false;
  for (let index = 0; index < typedSegments.length; index++) {
    const segment = routeSegments[offset + index];
    if (segment === null) {
      // In the middle of a route a typed value would fit any parameter, which says nothing.
      if (offset > 0 && index === 0) return false;
      continue;
    }
    const typed = typedSegments[index];
    const isLastTyped = index === typedSegments.length - 1 && !endsWithSlash;
    if (isLastTyped ? !segment.startsWith(typed) : segment !== typed) return false;
  }
  return true;
};

// 0: fits from the start of the route. 1: fits from a later segment. null: does not fit.
const fit = (routeSegments, typedSegments, endsWithSlash) => {
  if (fitsAt(routeSegments, typedSegments, endsWithSlash, 0)) return 0;
  if (!typedSegments.length) return null;
  for (let offset = 1; offset <= routeSegments.length - typedSegments.length; offset++) {
    if (fitsAt(routeSegments, typedSegments, endsWithSlash, offset)) return 1;
  }
  return null;
};

// The base path of a server (`/v1` in `https://api.test/v1`) may be typed before the route or left out.
export function basePathOf(baseUrl) {
  const match = String(baseUrl).match(/^(?:[a-z][a-z0-9+.-]*:\/\/[^/]*|\{\{[^}]*\}\})?(\/.*)?$/i);
  return match?.[1] ? segmentsOf(match[1]) : [];
}

const startsWithPrefix = (typedSegments, prefix) => prefix.length > 0 && prefix.every((segment, index) => typedSegments[index] === segment);

/** The routes that fit the typed URL, best first. Nothing is suggested until a path has been started. */
export const matchRoutes = (routes, typedUrl, { method } = {}) => {
  const { path } = splitTypedUrl(typedUrl);
  if (path === null) return [];

  const typedSegments = segmentsOf(path.toLowerCase());
  const endsWithSlash = path.endsWith('/');
  const onlyWord = typedSegments.length === 1 && !endsWithSlash ? typedSegments[0] : '';

  const scored = [];
  for (const route of routes) {
    const { match } = route;
    let score = fit(match.segments, typedSegments, endsWithSlash);
    if (score !== 0 && startsWithPrefix(typedSegments, match.prefix)) {
      const afterPrefix = fit(match.segments, typedSegments.slice(match.prefix.length), endsWithSlash);
      if (afterPrefix !== null && (score === null || afterPrefix < score)) score = afterPrefix;
    }
    if (score === null && onlyWord && match.path.includes(onlyWord)) score = 2;
    if (score === null) continue;
    // A route already written out in full has nothing left to complete.
    if (route.path === path && route.method === method) continue;
    scored.push({ route, score: score * 10 + (route.method === method ? 0 : 1) });
  }

  // Sources overlap (the code of a project and the description its server publishes); the stable sort
  // keeps the order the routes were given in, so of two equal routes the one from the earlier source stays.
  const seen = new Set();
  return scored
    .sort((a, b) => a.score - b.score || a.route.path.length - b.route.path.length || a.route.path.localeCompare(b.route.path))
    .map(({ route }) => route)
    .filter((route) => {
      const key = `${route.method} ${route.path}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_SUGGESTIONS);
};

const isSameRoute = (routeSegments, typedSegments) =>
  routeSegments.length === typedSegments.length
  && routeSegments.every((segment, index) => segment === null || segment === typedSegments[index]);

/**
 * The route a request already written out in full is a call to, or null. Unlike `matchRoutes`, which offers
 * what is left to type, this asks the description about the request as it stands: same method, and every
 * segment equal, a parameter of the route standing for any value. The server's base path may be typed or not.
 */
export const findRoute = (routes, url, method) => {
  const { path } = splitTypedUrl(url);
  if (path === null) return null;

  const typedSegments = segmentsOf(path.toLowerCase());
  const wantedMethod = String(method || '').toUpperCase();
  return routes.find(({ method: routeMethod, match }) => {
    if (routeMethod !== wantedMethod) return false;
    if (isSameRoute(match.segments, typedSegments)) return true;
    return startsWithPrefix(typedSegments, match.prefix) && isSameRoute(match.segments, typedSegments.slice(match.prefix.length));
  }) || null;
};

const requiredQuery = (request) =>
  (request?.params || []).filter((param) => param.type === 'query' && param.enabled).map((param) => `${param.name}=${param.value ?? ''}`);

const hasBody = (request) => Boolean(request?.body?.mode) && request.body.mode !== 'none';
const hasAuth = (request) => Boolean(request?.auth?.mode) && !['none', 'inherit'].includes(request.auth.mode);

// The headers the description asks for that the request does not send yet, by name.
const missingHeaders = (routeRequest, currentRequest) => {
  const present = new Set((currentRequest?.headers || []).map((header) => String(header.name || '').toLowerCase()));
  return (routeRequest?.headers || []).filter((header) => header.enabled && header.name && !present.has(header.name.toLowerCase()));
};

/**
 * What choosing a route changes in the request being edited. The server part the user typed is kept; when
 * none was typed the one in the description is used. Everything else only fills what is empty, so nothing
 * the user wrote is replaced: the body goes to a request that has none, headers are added when missing, and
 * the authentication is set only when `canSetAuth` says the request has none of its own or inherited.
 */
export const requestChangesFor = (route, { typedUrl, currentRequest, canSetAuth = false }) => {
  const { base, path: typedPath } = splitTypedUrl(typedUrl);
  const prefix = basePathOf(route.baseUrl);
  const typedSegments = segmentsOf(typedPath || '');
  const typedHasPrefix = prefix.length > 0 && prefix.every((segment, index) => typedSegments[index]?.toLowerCase() === segment.toLowerCase());

  let server = base;
  if (!server) server = route.baseUrl.replace(/\/$/, '');
  else if (typedHasPrefix) server = `${base}/${prefix.join('/')}`;

  const routeRequest = route.request;
  const query = requiredQuery(routeRequest);
  const changes = {
    url: `${server}${route.path}${query.length ? `?${query.join('&')}` : ''}`,
    method: route.method
  };
  if (hasBody(routeRequest) && !hasBody(currentRequest)) {
    changes.body = routeRequest.body;
  }
  const headers = missingHeaders(routeRequest, currentRequest);
  if (headers.length) {
    changes.headers = [...(currentRequest?.headers || []), ...headers];
  }
  if (canSetAuth && hasAuth(routeRequest)) {
    changes.auth = routeRequest.auth;
  }
  return changes;
};
