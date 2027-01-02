/**
 * Compares the routes an API declares (read from the project's code or from its OpenAPI description) with
 * the requests of a collection, and says where they no longer agree: a route with no request, a request
 * whose route is gone, a method that changed, a path parameter that was renamed, a route that was most
 * likely renamed. With a description, `findDescriptionDrift` also compares what each request sends. It is
 * deterministic, with a fixed score for renames, and reports only what the two lists show.
 */

import { compareWithOperation } from './contract';
import type { ContractChange } from './contract';

export type { ContractChange, ContractPlace } from './contract';

export type DriftKind = 'new-route' | 'missing-route' | 'method-changed' | 'param-renamed' | 'route-renamed' | 'contract';

export interface DriftRoute {
  method: string;
  /** `/users/:id` or `/users/{id}`. */
  path: string;
  /** Where the code declares it (`src/users.js:42`), when known. */
  location?: string;
  /** The start of the path is not known (where the router is mounted could not be found), so a request
   * whose path ends with this one is taken as a call to it. */
  startUnknown?: boolean;
  /** Another method of the same path that reaches the same code, so calling either is calling both. */
  sameAs?: string;
}

export interface DriftRequestRef {
  uid: string;
  name: string;
  /** The folders it sits in, from the outside in. */
  folders: string[];
  method: string;
  url: string;
}

export interface DriftFinding {
  kind: DriftKind;
  /** Absent for `new-route`. */
  request?: DriftRequestRef;
  /** Absent for `missing-route`. */
  route?: DriftRoute;
  /** For `param-renamed`: each path parameter the request names differently from the route. */
  params?: { from: string; to: string }[];
  /** For `contract`: what the request sends differently from what the description of its route asks for. */
  changes?: ContractChange[];
}

type Loose = any;

// A literal segment, compared without case, or a parameter: a named one (`:id`, `{id}`) or the value of a
// `{{variable}}`, which stands for any value and has no name of its own to compare. A catch-all (`*`,
// `{wildcard}`, `{*path}`, `:path*`, `<path:p>`) at the end of a route takes one segment or more.
interface Segment {
  literal: string | null;
  param: string | null;
  rest?: boolean;
}

interface Endpoint {
  method: string;
  segments: Segment[];
}

const decodeSafely = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch (error) {
    return text;
  }
};

const toSegment = (raw: string): Segment => {
  const catchAll = raw === '*' || /^\{(?:\*[^{}/]*|wildcard)\}$/.test(raw) || raw === ':wildcard' || /^:[^/]+\*$/.test(raw) || /^<path:[^>]+>$/.test(raw);
  if (catchAll) return { literal: null, param: null, rest: true };
  const named = raw.match(/^:([^/]+)$/) || raw.match(/^\{([^{}/]+)\}$/);
  if (named) return { literal: null, param: named[1] };
  if (/^\{\{[^{}]+\}\}$/.test(raw)) return { literal: null, param: null };
  return { literal: decodeSafely(raw).toLowerCase(), param: null };
};

const segmentsOf = (path: string): Segment[] => path.split('/').filter(Boolean).map(toSegment);

/**
 * `https://api.test/v1/users?x=1` -> base `https://api.test`, path `/v1/users`; `{{host}}/users` -> base
 * `{{host}}`. The base is what tells one API from another inside the same collection.
 */
export const splitRequestUrl = (url: string): { base: string; path: string } => {
  const withoutQuery = String(url || '').trim().split(/[?#]/)[0];
  const match = withoutQuery.match(/^((?:[a-z][a-z0-9+.-]*:\/\/)?[^/]*)(\/.*)?$/i);
  if (!match) return { base: withoutQuery, path: '' };
  return { base: match[1], path: match[2] || '' };
};

const isParam = (segment: Segment) => segment.literal === null;

// Two segments fit when they are the same word, or when either is a parameter.
const segmentsFit = (a: Segment, b: Segment) => isParam(a) || isParam(b) || a.literal === b.literal;

const literalHits = (route: Segment[], request: Segment[], offset: number) =>
  request.reduce((hits, segment, index) => hits + (segment.literal !== null && segment.literal === route[offset + index]?.literal ? 1 : 0), 0);

const isVariableBase = (base: string) => /^\{\{[^{}]+\}\}$/.test(base);

// Hosts that are this machine: a request to one of them is a request to the project being developed.
const isThisMachine = (base: string) => /^(?:[a-z]+:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(base);
const isLocalBase = (base: string) => isVariableBase(base) || isThisMachine(base);

/**
 * Where the request's path lines up with the whole route, or null. At offset 0 the two cover each other; at a
 * later offset the route's first, literal segments are taken to be in the request's base, which only a
 * `{{variable}}` can hold (`{{api}}` set to `http://localhost:3000/api`), and the rest must share a word with
 * the route: otherwise `{{host}}/accounts` would pass for `/users/:id`, the base standing in for `/users`.
 * A catch-all at the end of the route takes whatever is left of the request.
 */
const fullAlignment = (route: Segment[], request: Segment[], base: string): number | null => {
  const endsInRest = route.length > 0 && route[route.length - 1].rest === true;
  for (let offset = 0; offset <= route.length; offset++) {
    if (offset > 0 && (isParam(route[offset - 1]) || !isVariableBase(base))) break;
    const remaining = route.length - offset;
    if (request.length < remaining || (request.length > remaining && !endsInRest)) continue;
    if (remaining === 0 && offset > 0) break;
    const compared = request.slice(0, remaining);
    if (!compared.every((segment, index) => segmentsFit(route[offset + index], segment))) continue;
    if (offset > 0 && literalHits(route, compared, offset) === 0) continue;
    return offset;
  }
  return null;
};

const renamedParams = (route: Segment[], request: Segment[], offset: number) => {
  const renamed: { from: string; to: string }[] = [];
  request.forEach((segment, index) => {
    const routeSegment = route[offset + index];
    if (segment.param && routeSegment?.param && segment.param !== routeSegment.param) {
      renamed.push({ from: segment.param, to: routeSegment.param });
    }
  });
  return renamed;
};

// For a rename, a parameter of the route takes any value, but a parameter of the request only lines up with one
// of the route: otherwise `/api/people/:id/x` would be one step from `/api/members/:id`.
const routeSegmentTakes = (route: Segment, request: Segment) => isParam(route) || route.literal === request.literal;

// One segment changed, added or removed, and nothing else. With paths of equal length that is one segment
// that does not fit; with one segment more on either side, leaving it out makes the rest fit in order.
const isOneEditAway = (route: Segment[], request: Segment[]) => {
  if (route.length === request.length) {
    return route.filter((segment, index) => !routeSegmentTakes(segment, request[index])).length === 1;
  }
  if (Math.abs(route.length - request.length) !== 1) return false;
  const longer = route.length > request.length ? route : request;
  const shorter = longer === route ? request : route;
  const takes = (inRoute: Segment, inRequest: Segment) => routeSegmentTakes(inRoute, inRequest);
  for (let skipped = 0; skipped < longer.length; skipped++) {
    const rest = [...longer.slice(0, skipped), ...longer.slice(skipped + 1)];
    if (rest.every((segment, index) => (longer === route ? takes(segment, shorter[index]) : takes(shorter[index], segment)))) return true;
  }
  return false;
};

const sameShape = (route: Segment[], request: Segment[]) =>
  route.length === request.length && route.every((segment, index) => isParam(segment) === isParam(request[index]));

/**
 * How strongly a route looks like the request renamed, or null when it does not: the same method (checked by
 * the caller), one segment changed, added or removed, in a path of at least two, and either a word in common
 * beyond the start every route shares (`/api`), or the same parameters in the same places and some word in common.
 * `/api/people/:id` -> `/api/members/:id` is a rename; `/api/users/export` -> `/api/orders/:id` and `/users/:id` ->
 * `/orders/:id` are not. More words in common rank higher.
 */
const renameScore = (route: Segment[], request: Segment[], sharedStart: number): number | null => {
  const candidates = [route];
  if (request.length < route.length) candidates.push(route.slice(route.length - request.length));
  let best: number | null = null;
  for (const candidate of candidates) {
    if (Math.max(candidate.length, request.length) < 2 || Math.abs(candidate.length - request.length) > 1) continue;
    if (!isOneEditAway(candidate, request)) continue;
    const ownWords = new Set(candidate.slice(candidate === route ? sharedStart : 0).filter((segment) => !isParam(segment)).map((segment) => segment.literal));
    const shared = request.filter((segment) => segment.literal !== null && ownWords.has(segment.literal)).length;
    const anyWord = request.some((segment) => segment.literal !== null && candidate.some((other) => other.literal === segment.literal));
    if (shared === 0 && !(sameShape(candidate, request) && anyWord)) continue;
    if (best === null || shared > best) best = shared;
  }
  return best;
};

// The literal segments every route starts with (`/api/v1`), never a whole route.
const sharedStartOf = (endpoints: Endpoint[]) => {
  if (endpoints.length < 2) return 0;
  const shortest = Math.min(...endpoints.map((endpoint) => endpoint.segments.length));
  let length = 0;
  while (length < shortest - 1) {
    const literal = endpoints[0].segments[length].literal;
    if (literal === null || !endpoints.every((endpoint) => endpoint.segments[length].literal === literal)) break;
    length++;
  }
  return length;
};

// Frameworks answer these for routes declared under GET, and for CORS, without anyone writing them.
const IMPLICIT_METHODS = new Set(['HEAD', 'OPTIONS']);

// `settings` are those of each folder on the way: what they set is sent with the request.
const flattenRequests = (items: Loose[], folders: string[] = [], settings: Loose[] = [], out: { item: Loose; folders: string[]; settings: Loose[] }[] = []) => {
  for (const item of items || []) {
    if (!item) continue;
    if (item.type === 'folder') flattenRequests(item.items, [...folders, String(item.name || '')], [...settings, item.root?.request], out);
    else if (item.type === 'http-request' && !item.isTransient && typeof item.request?.url === 'string' && item.request.url.trim()) {
      out.push({ item, folders, settings });
    }
  }
  return out;
};

/**
 * The differences between the routes and the saved requests of a collection (`items` is its tree). Only
 * HTTP requests count. A request is checked only when it calls the API the routes describe: one to this
 * machine, or with the base of a request that matched a route by a word of its path or, when none did, one
 * whose base is a `{{variable}}`. So requests to other services do not show up as routes that are gone.
 */
export const findDrift = (routes: DriftRoute[], items: Loose[]): DriftFinding[] => compareRoutes(routes, items).findings;

/** A request that calls one route, and only one, under its method. */
interface DriftMatch {
  ref: DriftRequestRef;
  request: Loose;
  settings: Loose[];
  route: DriftRoute;
}

const compareRoutes = (routes: DriftRoute[], items: Loose[]): { findings: DriftFinding[]; matches: DriftMatch[] } => {
  if (!Array.isArray(routes) || routes.length === 0) return { findings: [], matches: [] };

  // A route whose start is unknown and whose own path is `/` could be any path at all: it says nothing either way.
  const comparable = routes.filter((route) => route && !(route.startUnknown && segmentsOf(String(route.path || '')).length === 0));
  const routeEndpoints = comparable.map((route) => ({
    route,
    endpoint: { method: String(route.method || '').toUpperCase(), segments: segmentsOf(String(route.path || '')) } as Endpoint
  }));
  const sharedStart = sharedStartOf(routeEndpoints.map(({ endpoint }) => endpoint));
  const requests = flattenRequests(items).map(({ item, folders, settings }) => {
    const method = String(item.request.method || 'GET').toUpperCase();
    const { base, path } = splitRequestUrl(item.request.url);
    return {
      ref: { uid: item.uid, name: String(item.name || ''), folders, method, url: item.request.url } as DriftRequestRef,
      request: item.request,
      settings,
      base,
      endpoint: { method, segments: segmentsOf(path) } as Endpoint
    };
  });
  type Request = (typeof requests)[number];
  type RouteEndpoint = (typeof routeEndpoints)[number];

  // A route whose start is unknown is compared with the end of the request's path, in every pass.
  const segmentsAgainst = ({ route, endpoint }: RouteEndpoint, request: Request) =>
    route.startUnknown ? request.endpoint.segments.slice(-endpoint.segments.length) : request.endpoint.segments;
  const alignAgainst = (routeEndpoint: RouteEndpoint, request: Request) => {
    const segments = segmentsAgainst(routeEndpoint, request);
    const offset = fullAlignment(routeEndpoint.endpoint.segments, segments, request.base);
    return offset === null ? null : { offset, segments };
  };

  const findings: DriftFinding[] = [];
  const matches: DriftMatch[] = [];
  const routeTaken = new Set<number>();
  const requestDone = new Set<number>();
  const apiBases = new Set<string>();

  // The same method and the same path: the request still fits its route, maybe under other parameter names.
  // A literal match is preferred to one through a parameter, so `/users/me` goes to its own route first; routes
  // that fit equally well (`/users/{id}` and `/users/{userId}` in two files) are all covered by it.
  requests.forEach((request, requestIndex) => {
    let bestScore = -Infinity;
    let best: { routeIndex: number; offset: number; segments: Segment[]; hits: number }[] = [];
    routeEndpoints.forEach((routeEndpoint, routeIndex) => {
      if (routeEndpoint.endpoint.method !== request.endpoint.method) return;
      const aligned = alignAgainst(routeEndpoint, request);
      if (!aligned) return;
      const hits = literalHits(routeEndpoint.endpoint.segments, aligned.segments, aligned.offset);
      const score = hits * 10 - aligned.offset;
      if (score > bestScore) {
        bestScore = score;
        best = [];
      }
      if (score === bestScore) best.push({ routeIndex, ...aligned, hits });
    });
    if (!best.length) return;
    requestDone.add(requestIndex);
    best.forEach(({ routeIndex }) => routeTaken.add(routeIndex));
    const [{ routeIndex, offset, segments, hits }] = best;
    const { route, endpoint } = routeEndpoints[routeIndex];
    if (isLocalBase(request.base) || (hits > 0 && !route.startUnknown)) apiBases.add(request.base);
    if (best.length === 1) matches.push({ ref: request.ref, request: request.request, settings: request.settings, route });
    const params = renamedParams(endpoint.segments, segments, offset);
    if (params.length) findings.push({ kind: 'param-renamed', request: request.ref, route, params });
  });

  // Two methods that reach the same code (`PUT` and `PATCH` of a Rails resource): a request for either covers both.
  const twinOf = new Map<number, number>();
  routeEndpoints.forEach(({ route }, routeIndex) => {
    const twin = route.sameAs ? routeEndpoints.findIndex((other) => other.route.path === route.path && other.endpoint.method === route.sameAs) : -1;
    if (twin !== -1) twinOf.set(routeIndex, twin);
  });
  const coverTwins = () => twinOf.forEach((twin, routeIndex) => {
    if (routeTaken.has(twin) || routeTaken.has(routeIndex)) [twin, routeIndex].forEach((index) => routeTaken.add(index));
  });
  coverTwins();

  const callsThisApi = (base: string) => isThisMachine(base) || (apiBases.size ? apiBases.has(base) : isVariableBase(base));
  const open = () => requests.map((request, index) => ({ request, index })).filter(({ request, index }) => !requestDone.has(index) && callsThisApi(request.base));

  // The same path under another method. HEAD and OPTIONS are answered on any path that exists; any other method
  // counts as changed only when one route, not yet covered, could be its new one.
  for (const { request, index } of open()) {
    const candidates = routeEndpoints
      .map((routeEndpoint, routeIndex) => ({ routeEndpoint, routeIndex }))
      .flatMap(({ routeEndpoint, routeIndex }) => {
        if (routeEndpoint.endpoint.method === request.endpoint.method) return [];
        const aligned = alignAgainst(routeEndpoint, request);
        return aligned ? [{ routeEndpoint, routeIndex, aligned }] : [];
      });
    if (IMPLICIT_METHODS.has(request.endpoint.method)) {
      if (candidates.length) requestDone.add(index);
      continue;
    }
    // `/users/:id` is not a call to `POST /users/login`: a fixed word of the route has to be in the request.
    const free = candidates.filter(({ routeEndpoint, routeIndex, aligned: { offset, segments } }) =>
      !routeTaken.has(routeIndex) && !twinOf.has(routeIndex) && segments.every((segment, at) => !routeEndpoint.endpoint.segments[offset + at] || routeSegmentTakes(routeEndpoint.endpoint.segments[offset + at], segment)));
    if (free.length !== 1) continue;
    requestDone.add(index);
    routeTaken.add(free[0].routeIndex);
    findings.push({ kind: 'method-changed', request: request.ref, route: free[0].routeEndpoint.route });
  }

  // A rename always keeps a word, so only the routes that share one with the request are worth scoring.
  const routesByWord = new Map<string, number[]>();
  routeEndpoints.forEach(({ endpoint }, routeIndex) => {
    for (const word of new Set(endpoint.segments.map((segment) => segment.literal).filter((literal): literal is string => literal !== null))) {
      const key = `${endpoint.method} ${word}`;
      routesByWord.set(key, [...(routesByWord.get(key) || []), routeIndex]);
    }
  });

  // Of what is left, the route under the same method that looks most like the request renamed.
  for (const { request, index } of open()) {
    let best: { routeIndex: number; score: number } | null = null;
    const candidates = new Set<number>();
    for (const segment of request.endpoint.segments) {
      if (segment.literal !== null) (routesByWord.get(`${request.endpoint.method} ${segment.literal}`) || []).forEach((routeIndex) => candidates.add(routeIndex));
    }
    [...candidates].sort((a, b) => a - b).forEach((routeIndex) => {
      const routeEndpoint = routeEndpoints[routeIndex];
      if (routeTaken.has(routeIndex)) return;
      const score = renameScore(routeEndpoint.endpoint.segments, segmentsAgainst(routeEndpoint, request), routeEndpoint.route.startUnknown ? 0 : sharedStart);
      if (score !== null && (!best || score > best.score)) best = { routeIndex, score };
    });
    if (!best) continue;
    const { routeIndex } = best;
    requestDone.add(index);
    routeTaken.add(routeIndex);
    findings.push({ kind: 'route-renamed', request: request.ref, route: routeEndpoints[routeIndex].route });
  }

  for (const { request, index } of open()) {
    requestDone.add(index);
    findings.push({ kind: 'missing-route', request: request.ref });
  }
  coverTwins();
  routeEndpoints.forEach(({ route }, routeIndex) => {
    if (!routeTaken.has(routeIndex) && !twinOf.has(routeIndex)) findings.push({ kind: 'new-route', route });
  });

  return { findings, matches };
};

const MAX_START_SEGMENTS = 3;
const MIN_ROUTES_FOR_START = 3;

/**
 * The start (`/api`) that the requests add to every route read from the code, or ''. A proxy or a line of code
 * Routejay does not read can put it there, and then no request would fit. It is taken for one only when hardly
 * any request fits a route as it is and, without that same start, requests reach at least three of them, and
 * at least a quarter of all.
 */
export const findOutsideStart = (routes: DriftRoute[], items: Loose[]): string => {
  if (routes.some((route) => route.startUnknown)) return '';
  const endpoints = routes.map((route) => ({ method: route.method.toUpperCase(), segments: segmentsOf(route.path) }));
  // Places of the routes a path calls, with a word in common so that `/:slug` does not fit everything
  const called = (method: string, segments: Segment[], base: string) => endpoints.flatMap((route, index) => {
    if (route.method !== method) return [];
    const offset = fullAlignment(route.segments, segments, base);
    return offset !== null && literalHits(route.segments, segments, offset) > 0 ? [index] : [];
  });

  const calledAsIs = new Set<number>();
  const calledWithout = new Map<string, Set<number>>();
  for (const { item } of flattenRequests(items)) {
    const method = String(item.request.method || 'GET').toUpperCase();
    const { base, path } = splitRequestUrl(item.request.url);
    const words = path.split('/').filter(Boolean);
    const segments = words.map(toSegment);
    called(method, segments, base).forEach((index) => calledAsIs.add(index));
    for (let length = 1; length <= MAX_START_SEGMENTS && length < segments.length && segments[length - 1].literal !== null; length++) {
      const start = `/${words.slice(0, length).join('/')}`;
      if (!calledWithout.has(start)) calledWithout.set(start, new Set());
      // Without a base, so the start of the route cannot be taken to be in a variable
      called(method, segments.slice(length), '').forEach((index) => calledWithout.get(start)!.add(index));
    }
  }

  const [start, reached] = [...calledWithout].sort((a, b) => b[1].size - a[1].size || a[0].length - b[0].length)[0] ?? ['', new Set()];
  const isEnough = reached.size >= MIN_ROUTES_FOR_START && reached.size * 4 >= routes.length && calledAsIs.size * 4 <= reached.size;
  return isEnough ? start : '';
};

const DESCRIBED_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'];

// `/api/v1` for a server at `http://localhost:3000/api/v1`; the routes of a description are below it.
const serverPathOf = (spec: Loose): string => {
  const url = spec.swagger ? spec.basePath : spec.servers?.[0]?.url;
  if (typeof url !== 'string') return '';
  const path = url.replace(/^(?:[a-z][a-z0-9+.-]*:)?\/\/[^/]*/i, '').replace(/^\{[^}]*\}/, '');
  const segments = path.replace(/\{([^}]+)\}/g, '{{$1}}').split('/').filter(Boolean);
  return segments.length ? `/${segments.join('/')}` : '';
};

/**
 * The differences between an OpenAPI or Swagger description and the saved requests of a collection: those of
 * their routes (`findDrift`) and, for a request that calls a described route, those of what it sends. A
 * description, or a single operation, that Routejay wrote from source code knows the route only, so nothing is said
 * of the rest. `root` is
 * the collection's own settings.
 */
export const findDescriptionDrift = (spec: Loose, items: Loose[], root?: Loose): DriftFinding[] => compareWithDescription(spec, items, root).findings;

/** The same, with the start the requests add to every route read from the code (`findOutsideStart`), or ''. */
export const compareWithDescription = (spec: Loose, items: Loose[], root?: Loose): { findings: DriftFinding[]; outsideStart: string } => {
  const isDescription = spec && typeof spec === 'object' && (spec.openapi || spec.swagger) && spec.paths && typeof spec.paths === 'object';
  if (!isDescription) return { findings: [], outsideStart: '' };

  const serverPath = serverPathOf(spec);
  const operations = new Map<DriftRoute, { pathItem: Loose; operation: Loose }>();
  for (const [rawPath, pathItem] of Object.entries<Loose>(spec.paths)) {
    if (!pathItem || typeof pathItem !== 'object') continue;
    const path = `${rawPath.startsWith('/') ? '' : '/'}${rawPath}`.replace(/\{([^}/]+)\}/g, ':$1');
    for (const method of DESCRIBED_METHODS) {
      const operation = pathItem[method];
      if (!operation || typeof operation !== 'object') continue;
      const route: DriftRoute = {
        method: method.toUpperCase(),
        path: `${serverPath}${path}`,
        ...(typeof operation['x-routejay-source'] === 'string' ? { location: operation['x-routejay-source'] } : {}),
        ...(operation['x-routejay-incomplete'] ? { startUnknown: true } : {}),
        ...(typeof operation['x-routejay-same-as'] === 'string' ? { sameAs: operation['x-routejay-same-as'].toUpperCase() } : {})
      };
      operations.set(route, { pathItem, operation });
    }
  }

  const isGenerated = spec['x-routejay-generated'] === true;
  const contractFindings = (matches: DriftMatch[]): DriftFinding[] => matches.flatMap(({ ref, request, settings, route }) => {
    const { pathItem, operation } = operations.get(route)!;
    const isFromCode = isGenerated || operation['x-routejay-generated'] === true;
    if (isFromCode) return [];
    const changes = compareWithOperation(spec, pathItem, operation, request, [root?.request, ...settings]);
    return changes.length ? [{ kind: 'contract' as const, request: ref, route, changes }] : [];
  });

  const routes = [...operations.keys()];
  const asWritten = compareRoutes(routes, items);
  // Looking for a start is worth it only when most routes are left without a request
  const outsideStart = isGenerated && asWritten.matches.length * 4 <= routes.length ? findOutsideStart(routes, items) : '';
  if (!outsideStart) return { findings: [...asWritten.findings, ...contractFindings(asWritten.matches)], outsideStart };

  const withStart = routes.map((route) => ({ ...route, path: `${outsideStart}${route.path === '/' ? '' : route.path}` }));
  return { findings: findDrift(withStart, items), outsideStart };
};

export interface DriftFix {
  method: string;
  /** The request's URL with the new path; its base, query and fragment are kept. */
  url: string;
  /** Path parameters that take a new name, so their values can follow. */
  params: { from: string; to: string }[];
}

// For each segment of `route`, the index of the request segment it stands for, or null for one the request lacks.
type Mapping = (number | null)[];

// Every way the two line up with one segment changed, added or removed.
const oneEditMappings = (route: Segment[], request: Segment[]): Mapping[] => {
  const indexes = route.map((_, index) => index);
  if (route.length === request.length) return isOneEditAway(route, request) ? [indexes] : [];
  if (Math.abs(route.length - request.length) !== 1) return [];
  const added = route.length > request.length;
  return Array.from({ length: Math.max(route.length, request.length) }, (_, skipped) =>
    indexes.map((index) => {
      if (index < skipped) return index;
      if (!added) return index + 1;
      return index === skipped ? null : index - 1;
    })
  ).filter((mapping) => mapping.every((at, index) => at === null || routeSegmentTakes(route[index], request[at])));
};

// A parameter, a `{{variable}}`, or a literal with a digit in it (`7`, `a3f9c`), not a plain word.
const looksLikeValue = (segment: Segment) => segment.literal === null || /\d/.test(segment.literal);

const isWordForParam = (inRoute: Segment | undefined, inRequest: Segment) => Boolean(inRoute?.param) && !looksLikeValue(inRequest);

// How well the request's segments sit in the route's places: the same words first, then parameters under the
// same name, then values, rather than words, in the places of parameters.
const mappingScore = (route: Segment[], request: Segment[], mapping: Mapping) =>
  mapping.reduce<number>((score, at, index) => {
    if (at === null) return score;
    const inRoute = route[index];
    const inRequest = request[at];
    if (inRoute.literal !== null) return score + (inRoute.literal === inRequest.literal ? 10000 : 0);
    return score + (inRoute.param === inRequest.param ? 100 : 0) + (looksLikeValue(inRequest) ? 1 : 0);
  }, 0);

// What can be written in a URL as it is. A pattern (`files-{name}`, `:id(\d+)`, `{id:int}`) cannot.
const isPlain = (text: string) => /^[^\s{}()[\]*?#:<>\\]+$/.test(text);

/**
 * The change to a saved request that makes it fit the route again, for a finding of `findDrift`. Only the
 * method and the path of the URL change. A value the request gives a path parameter (`7`, `{{id}}`) is kept; a
 * parameter it names (`:id`) takes the route's name. Null for a route with no request, a request whose route is
 * gone, and whenever the path cannot be told for certain: two ways of lining it up that fit equally well, two
 * different parameters that would end up under one name, or a plain word in the place of a parameter
 * (`/users/search` for `/users/:id`), which may be a value or a route that is gone.
 */
export const proposeDriftFix = (finding: DriftFinding | null | undefined): DriftFix | null => {
  if (!finding?.request || !finding.route) return null;
  const { kind, request, route } = finding;
  const url = String(request.url || '').trim();
  const { base, path } = splitRequestUrl(url);
  const raw = path.split('/').filter(Boolean);
  const routeRaw = String(route.path || '').split('/').filter(Boolean);
  const routeSegments = routeRaw.map(toSegment);

  // As `findDrift` compares: a route whose start is unknown, with the end of the request's path.
  const start = route.startUnknown ? Math.max(0, raw.length - routeSegments.length) : 0;
  const segments = raw.slice(start).map(toSegment);

  // Each path parameter of the new path, with the name it had in the request: null when it is a new one.
  const named: { from: string | null; to: string }[] = [];
  const place = (requestRaw: string | null, to: string) => {
    const from = requestRaw === null ? null : toSegment(requestRaw).param;
    if (requestRaw !== null && from === null) return requestRaw;
    named.push({ from, to });
    return from === to && requestRaw !== null ? requestRaw : `:${to}`;
  };
  const keep = (requestRaw: string) => place(requestRaw, toSegment(requestRaw).param || '');

  const before = raw.slice(0, start).map(keep);
  let after: string[];
  if (kind === 'method-changed' || kind === 'param-renamed') {
    const offset = fullAlignment(routeSegments, segments, base);
    if (offset === null) return null;
    if (kind === 'method-changed' && segments.some((segment, index) => isWordForParam(routeSegments[offset + index], segment))) return null;
    after = segments.map((_, index) => {
      const requestRaw = raw[start + index];
      const param = routeSegments[offset + index]?.param;
      return param ? place(requestRaw, param) : keep(requestRaw);
    });
  } else if (kind === 'route-renamed') {
    if (routeSegments.some((segment) => segment.rest)) return null;
    const offsets = [0];
    const missing = routeSegments.length - segments.length;
    // Only a `{{variable}}` base can hold the start of the route, and only its literal segments.
    if (missing > 0 && isVariableBase(base) && !routeSegments.slice(0, missing).some(isParam)) offsets.push(missing);
    const ways = offsets
      .flatMap((offset) => {
        const candidate = routeSegments.slice(offset);
        return oneEditMappings(candidate, segments).map((mapping) => ({ offset, mapping, score: mappingScore(candidate, segments, mapping) }));
      })
      .sort((a, b) => b.score - a.score);
    if (!ways.length || ways[1]?.score === ways[0].score) return null;
    const [{ offset, mapping }] = ways;
    if (mapping.some((at, index) => at !== null && isWordForParam(routeSegments[offset + index], segments[at]))) return null;
    const written = mapping.map((at, index) => {
      const segment = routeSegments[offset + index];
      const requestRaw = at === null ? null : raw[start + at];
      if (segment.param) return place(requestRaw, segment.param);
      if (requestRaw !== null && segment.literal === toSegment(requestRaw).literal) return requestRaw;
      return isPlain(routeRaw[offset + index]) ? routeRaw[offset + index] : null;
    });
    if (written.some((segment) => segment === null)) return null;
    after = written as string[];
  } else {
    return null;
  }

  const sources = new Map<string, string | null>();
  for (const { from, to } of named) {
    if (from !== to && !isPlain(to)) return null;
    if (sources.has(to) && sources.get(to) !== from) return null;
    sources.set(to, from);
  }
  const params = [...sources].flatMap(([to, from]) => (from !== null && from !== to ? [{ from, to }] : []));

  const newPath = [...before, ...after];
  const isSamePath = newPath.length === raw.length && newPath.every((segment, index) => segment === raw[index]);
  // Route readers drop a slash at the end, so the request's own is the one to trust.
  const slash = raw.length && path.endsWith('/') ? '/' : '';
  return {
    method: kind === 'method-changed' ? String(route.method).toUpperCase() : request.method,
    url: isSamePath ? request.url : `${base}${newPath.length ? `/${newPath.join('/')}` : ''}${slash}${url.slice(base.length + path.length)}`,
    params
  };
};
