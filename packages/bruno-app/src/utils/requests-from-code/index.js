import { parsePathParams } from 'utils/url';
import { sanitizeName, validateName } from 'utils/common/regex';
import { uuid } from 'utils/common';
import { buildRoutes, flattenRequests, splitTypedUrl } from 'utils/openapi-routes';

/**
 * Works out the requests that would call the routes of a project no request calls yet. Nothing is written here:
 * the user sees the proposal, changes the server if it is wrong, and chooses which ones to create.
 */

const DEFAULT_SERVER = '{{baseUrl}}';
const MAX_FILENAME = 100;

const segmentsOf = (path) => String(path || '').split('/').filter(Boolean);
const isParameter = (segment) => /^[:{]/.test(segment);
const isVariable = (base) => /^\{\{[^{}]+\}\}$/.test(base);
const pathOf = (segments) => segments.map((segment) => `/${segment}`).join('');

const mostCommon = (values) => {
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
};

// The end both paths have in common covers the shorter one, and at least one fixed word is the same in both.
const endsAlike = (a, b) => {
  const length = Math.min(a.length, b.length);
  let equalWords = 0;
  for (let back = 1; back <= length; back++) {
    const [one, other] = [a[a.length - back], b[b.length - back]];
    if (isParameter(one) || isParameter(other)) continue;
    if (one.toLowerCase() !== other.toLowerCase()) return false;
    equalWords++;
  }
  return equalWords > 0;
};

/**
 * How the saved requests reach the project: the server they use, the start of the routes that server's variable
 * already holds (`{{baseUrl}}` being `http://localhost:3000/api`), and the start they add to the routes whose
 * router could not be placed.
 */
const howRequestsCall = (routes, items) => {
  const servers = [];
  const starts = [];
  const bases = [];
  for (const { request, isTransient } of flattenRequests(items)) {
    if (isTransient) continue;
    const { base, path } = splitTypedUrl(request.url);
    if (!base) continue;
    bases.push(base);
    const called = segmentsOf(path);
    const [closest] = routes
      .filter((route) => route.method === String(request.method || 'GET').toUpperCase())
      .map((route) => ({ route, declared: segmentsOf(route.path) }))
      .filter(({ declared }) => endsAlike(declared, called))
      .sort((a, b) => Math.abs(a.declared.length - called.length) - Math.abs(b.declared.length - called.length));
    if (!closest) continue;

    const { route, declared } = closest;
    const missing = declared.length - called.length;
    if (route.startUnknown) {
      if (missing <= 0) starts.push(pathOf(called.slice(0, -missing)));
      servers.push(JSON.stringify({ server: base, held: '' }));
    } else if (missing === 0 || (missing > 0 && isVariable(base))) {
      const held = declared.slice(0, missing);
      if (!held.some(isParameter)) servers.push(JSON.stringify({ server: base, held: pathOf(held) }));
    }
  }
  const voted = mostCommon(servers);
  return {
    ...(voted ? JSON.parse(voted) : { server: mostCommon(bases), held: '' }),
    start: mostCommon(starts)
  };
};

const isUsualStart = (segment) => /^(?:api|rest|v\d+(?:\.\d+)*)$/i.test(segment);

const groupOf = (tag, path) => tag || segmentsOf(path).find((segment) => !isUsualStart(segment) && !isParameter(segment)) || '';

const filenameOf = (name) => {
  const filename = sanitizeName(sanitizeName(name.replace(/[/:]+/g, ' ').replace(/\s+/g, ' ')).slice(0, MAX_FILENAME));
  return validateName(filename) ? filename : 'request';
};

const requestFor = (route, path, { withAuth }) => {
  const described = route.request || {};
  const params = described.params || [];
  const query = params.filter(({ type, enabled }) => type === 'query' && enabled).map(({ name, value }) => `${name}=${value ?? ''}`);
  const known = new Set(params.filter(({ type }) => type === 'path').map(({ name }) => name));
  const pathParams = parsePathParams(`http://host${path}`)
    .filter(({ name }) => !known.has(name))
    .map(({ name }) => ({ uid: uuid(), name, value: '', description: '', type: 'path', enabled: true }));
  const ownAuth = described.auth?.mode && !['none', 'inherit'].includes(described.auth.mode);
  return {
    method: route.method,
    path: `${path}${query.length ? `?${query.join('&')}` : ''}`,
    headers: described.headers || [],
    params: [...params, ...pathParams],
    ...(described.body && { body: described.body }),
    auth: withAuth && ownAuth ? described.auth : { mode: 'inherit' }
  };
};

/**
 * `findings` are the differences found with `project.spec` (`findCodeDrift`); the new routes among them are the ones
 * proposed. Each request comes with its path, to be put after the server the user confirms, and `folder`, the name
 * of the folder it goes in or '' for the collection itself.
 */
export const proposeRequests = (project, findings, collection) => {
  const projectName = project.projectPath.split(/[\\/]/).filter(Boolean).pop();
  const routes = buildRoutes(project.spec, projectName);

  // The path of a finding also has what comes before the routes: the server's path, or the start set outside the code.
  const found = findings.filter(({ kind }) => kind === 'new-route').flatMap(({ route: { method, path, location } }) => {
    const [route] = routes
      .filter((each) => each.method === method && each.location === location && (path === each.path || path.endsWith(each.path) || each.path === '/'))
      .sort((a, b) => b.path.length - a.path.length);
    return route ? [{ route, path }] : [];
  });
  if (!found.length) return { server: DEFAULT_SERVER, requests: [] };

  const [first] = found;
  const before = first.route.path === '/' ? first.path.replace(/\/$/, '') : first.path.slice(0, -first.route.path.length);
  const { server, held, start } = howRequestsCall(routes.map(({ method, path, startUnknown }) => ({ method, startUnknown, path: `${before}${path}` })), collection.items);

  const folders = new Map((collection.items || []).filter(({ type }) => type === 'folder').map(({ name }) => [String(name).toLowerCase(), name]));
  const collectionAuth = collection.root?.request?.auth?.mode;
  const withAuth = !collectionAuth || collectionAuth === 'none';

  const requests = found.map(({ route, path: fullPath }, index) => {
    const placed = route.startUnknown && start ? `${start}${fullPath}` : fullPath;
    const path = held && (placed === held || placed.startsWith(`${held}/`)) ? placed.slice(held.length) : placed;
    const name = route.name && route.name !== route.location ? route.name : `${route.method} ${path || '/'}`;
    return {
      id: `${index}`,
      name,
      filename: filenameOf(name),
      group: groupOf(route.tag, path),
      location: route.location,
      // Without a request that shows where its router is mounted, the path is most likely short of its start.
      isPathUnsure: Boolean(route.startUnknown) && start === undefined,
      request: requestFor(route, path, { withAuth })
    };
  });

  const sizes = new Map();
  requests.forEach(({ group }) => sizes.set(group.toLowerCase(), (sizes.get(group.toLowerCase()) || 0) + 1));
  return {
    server: server || splitTypedUrl(first.route.baseUrl).base || DEFAULT_SERVER,
    requests: requests.map(({ group, ...request }) => {
      const key = group.toLowerCase();
      // A folder for a single request would be one more click to reach it.
      if (!key || (sizes.get(key) === 1 && !folders.has(key))) return { ...request, folder: '' };
      if (!folders.has(key)) folders.set(key, group);
      return { ...request, folder: folders.get(key) };
    })
  };
};
