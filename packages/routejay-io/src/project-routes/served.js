const METHOD = /^(get|post|put|patch|delete|head|options|trace)$/i;

const operationsOf = (spec) =>
  Object.entries(spec?.paths || {}).flatMap(([path, pathItem]) =>
    Object.entries(pathItem || {})
      .filter(([method, operation]) => METHOD.test(method) && operation && typeof operation === 'object')
      .map(([method, operation]) => ({ path, method: method.toLowerCase(), operation })));

/** The routes of the code when a description was read, to know later which ones the code no longer has. */
const listCodeRoutes = (spec) =>
  operationsOf(spec).map(({ path, method, operation }) => ({ path, method, ...(operation['x-routejay-incomplete'] ? { incomplete: true } : {}) }));

const pathOfUrl = (url) => {
  const path = String(url || '').replace(/^(?:[a-z][a-z0-9+.-]*:)?\/\/[^/]*/i, '').replace(/^\{[^}]*\}/, '');
  const segments = path.split('/').filter(Boolean);
  return segments.length ? `/${segments.join('/')}` : '';
};

const originOfUrl = (url) => {
  try {
    return new URL(url).origin;
  } catch (error) {
    return null;
  }
};

// A description may list several servers: the one that was read says where its routes start, else the first.
const serverPathOf = (spec, origin) => {
  if (spec.swagger) return pathOfUrl(spec.basePath);
  const servers = Array.isArray(spec.servers) ? spec.servers.filter((server) => typeof server?.url === 'string') : [];
  return pathOfUrl((servers.find(({ url }) => originOfUrl(url) === origin) || servers[0])?.url);
};

// `/users/{id}/` and `/users/{userId}` are the same route
const shapeOf = (path) => path.split('/').filter(Boolean).map((segment) => segment.replace(/\{[^}]*\}/g, '{}')).join('/');

const createFinder = (codeRoutes, start) => {
  const whole = new Map();
  const endings = [];
  for (const route of codeRoutes) {
    const shape = shapeOf(`${route.incomplete ? '' : start}${route.path}`);
    if (route.incomplete && shape) endings.push({ ending: `/${shape}`, route });
    else whole.set(`${route.method} ${shape}`, route);
  }
  return ({ method, path }) => {
    const shape = shapeOf(path);
    return whole.get(`${method} ${shape}`) || endings.find(({ ending, route }) => route.method === method && `/${shape}`.endsWith(ending))?.route || null;
  };
};

/**
 * The routes read from the code together with the description its server publishes, which knows what each one
 * takes. `served` is what was kept when the server was read: `{ url, readAt, spec, codeRoutes }`.
 *
 * The code goes on being the one that says which routes there are: one it had at that moment and no longer has is
 * left out, and one written since is added with what the code tells of it. A route the code never showed stays,
 * because the server is certain of it and the reading of the code is not.
 */
const mergeServedDescription = (codeSpec, served) => {
  const origin = originOfUrl(served.url);
  const serverPath = serverPathOf(served.spec, origin);
  const describedOperations = operationsOf(served.spec).map((described) => ({
    ...described,
    path: `${serverPath}${described.path.startsWith('/') ? '' : '/'}${described.path}`
  }));

  // The code may leave out the start its server adds to every route
  const startThatFits = (codeRoutes) => {
    const matchesWith = (start) => describedOperations.filter(createFinder(codeRoutes, start)).length;
    return serverPath && matchesWith(serverPath) > matchesWith('') ? serverPath : '';
  };
  const start = startThatFits(served.codeRoutes);
  const findThen = createFinder(served.codeRoutes, start);
  const codeOperations = operationsOf(codeSpec).map(({ operation, ...route }) => ({ ...route, operation, incomplete: Boolean(operation['x-routejay-incomplete']) }));
  const findNow = createFinder(codeOperations, start);

  const paths = {};
  for (const [path, pathItem] of Object.entries(served.spec.paths)) {
    const shared = Object.entries(pathItem || {}).filter(([key]) => !METHOD.test(key));
    paths[`${serverPath}${path.startsWith('/') ? '' : '/'}${path}`] = Object.fromEntries(shared);
  }

  const described = new Set();
  for (const { path, method, operation } of describedOperations) {
    const now = findNow({ path, method });
    const then = findThen({ path, method });
    if (then && now?.path !== then.path) continue;
    if (now) described.add(now);
    const sameAs = now?.operation['x-routejay-same-as'];
    paths[path][method] = {
      ...operation,
      ...(now ? { 'x-routejay-source': now.operation['x-routejay-source'] } : {}),
      ...(sameAs ? { 'x-routejay-same-as': sameAs } : {})
    };
  }
  for (const route of codeOperations) {
    if (described.has(route)) continue;
    const path = `${route.incomplete ? '' : start}${route.path}`;
    paths[path] = { ...paths[path], [route.method]: { ...route.operation, 'x-routejay-generated': true } };
  }

  const { basePath, host, schemes, ...rest } = served.spec;
  const server = served.spec.swagger
    ? { host: new URL(served.url).host, schemes: [new URL(served.url).protocol.replace(':', '')] }
    : { servers: [{ url: origin }] };
  const withRoutes = Object.entries(paths).filter(([, pathItem]) => Object.keys(pathItem).some((key) => METHOD.test(key)));
  return { ...rest, ...server, paths: Object.fromEntries(withRoutes) };
};

/** What was read of a project (`readProjectRoutes`), completed with the description its server published. */
const withServedDescription = (project, served) => {
  // A description in the folder is up to date with the code; one read from the server once is not
  if (!served || project.source === 'file') return project;
  const spec = mergeServedDescription(project.spec, served);
  const operations = operationsOf(spec);
  return {
    ...project,
    source: 'server',
    specUrl: served.url,
    readAt: served.readAt,
    spec,
    routeCount: operations.length,
    incompleteCount: operations.filter(({ operation }) => operation['x-routejay-incomplete']).length
  };
};

export { listCodeRoutes, withServedDescription };
