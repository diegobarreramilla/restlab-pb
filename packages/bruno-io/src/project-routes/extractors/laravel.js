import { HTTP_METHODS, lineAt, joinPaths, blankComments, insideBrackets, splitArguments, plainString, singular } from './shared';

/**
 * Laravel (and Lumen): `Route::get('/users/{id}', ...)`, resources and groups in the files of `routes/`,
 * under the prefix the application gives each file (`api` for `routes/api.php`).
 */

const ROUTE_FILE = /(^|\/)routes\/(?:.*\/)?[\w.-]+\.php$/;
const WITHOUT_ROUTES = /(^|\/)(console|channels|breadcrumbs)\.php$/;
const START = /\bRoute::|\$(?:router|app|api|route)->|\brequire(?:_once)?\b|\binclude(?:_once)?\b/g;

const RESOURCE = [
  { action: 'index', method: 'get', path: '' },
  { action: 'create', method: 'get', path: 'create', page: true },
  { action: 'store', method: 'post', path: '' },
  { action: 'show', method: 'get', path: '{*}' },
  { action: 'edit', method: 'get', path: '{*}/edit', page: true },
  { action: 'update', method: 'patch', path: '{*}' },
  { action: 'update', method: 'put', path: '{*}', sameAs: 'patch' },
  { action: 'destroy', method: 'delete', path: '{*}' }
];

const toOpenApiPath = (path) => path.replace(/\{(\w+)(?::\w+)?\??\}/g, '{$1}');
const stringsIn = (text = '') => [...text.matchAll(/(['"])([^'"\n]*)\1/g)].map((match) => match[2]);
const entryOf = (arrayText, key) => splitArguments(insideBrackets(arrayText, 0)?.text || '')
  .map((piece) => piece.match(/^(['"])(.+?)\1\s*=>\s*([\s\S]+)$/))
  .find((match) => match?.[2] === key)?.[3];

// `Route::prefix('x')->get('/y', f)` from its first name on: the calls, and where the chain ends.
const chainAt = (content, start) => {
  const calls = [];
  let at = start;
  for (;;) {
    const name = content.slice(at).match(/^\s*(\w+)\s*\(/);
    if (!name) break;
    const open = at + name[0].length - 1;
    const inside = insideBrackets(content, open);
    if (!inside) break;
    calls.push({ name: name[1], args: inside.text, argsAt: open + 1 });
    at = inside.end;
    const arrow = content.slice(at).match(/^\s*->/);
    if (!arrow) break;
    at += arrow[0].length;
  }
  return { calls, end: Math.max(at, start) };
};

const resourceRoutes = (name, options, apiOnly) => {
  const pieces = name.split('.');
  const parameter = (piece) => options.parameters?.[piece] || singular(piece.split('/').pop()).replace(/-/g, '_');
  const parents = pieces.slice(0, -1).map((piece) => `${piece}/{${parameter(piece)}}`);
  const last = pieces[pieces.length - 1];
  return RESOURCE
    .filter(({ action, page }) => !(apiOnly && page) && (!options.only || options.only.includes(action)) && !options.except?.includes(action))
    .map(({ method, path, sameAs }) => ({
      method,
      sameAs,
      path: joinPaths(...(options.shallow && path.startsWith('{*}') ? [] : parents), last, path.replace('*', parameter(last)))
    }));
};

const readLaravelRoutes = (files) => {
  const php = files.filter((file) => file.path.endsWith('.php'));
  const routeFiles = new Map(php
    .filter((file) => ROUTE_FILE.test(file.path) && !WITHOUT_ROUTES.test(file.path))
    .map((file) => [file.path, blankComments(file.content, { line: ['//', '#'] })]));
  if (![...routeFiles.values()].some((content) => /\bRoute::|\$(router|app|api)->/.test(content))) return [];

  // `base_path('routes/admin.php')`, `__DIR__.'/admin.php'` -> the route file it names
  const namedFile = (expression, fromFile) => {
    const name = stringsIn(expression).find((text) => text.endsWith('.php'));
    if (!name) return null;
    const relative = name.replace(/^(?:\.{0,2}\/)+/, '');
    const folder = fromFile.split('/').slice(0, -1).join('/');
    const beside = folder ? `${folder}/${relative}` : relative;
    if (routeFiles.has(beside)) return beside;
    return [...routeFiles.keys()].filter((path) => path === relative || path.endsWith(`/${relative}`)).sort((a, b) => a.length - b.length)[0] || null;
  };

  const routes = [];
  const read = new Set();

  const readFile = (path, context) => {
    if (context.depth > 6 || !routeFiles.has(path)) return;
    read.add(path);
    readRange(path, routeFiles.get(path), 0, routeFiles.get(path).length, { ...context, depth: context.depth + 1 });
  };

  const readRange = (file, content, from, to, context) => {
    const start = new RegExp(START.source, 'g');
    start.lastIndex = from;
    let match;
    while ((match = start.exec(content)) && match.index < to) {
      if (/^(require|include)/.test(match[0])) {
        const statement = content.slice(match.index, content.indexOf(';', match.index));
        const target = namedFile(statement, file);
        if (target && target !== file) readFile(target, context);
        continue;
      }
      const { calls, end } = chainAt(content, match.index + match[0].length);
      if (!calls.length) continue;
      readChain(file, content, calls, match.index, context);
      start.lastIndex = Math.max(end, start.lastIndex);
    }
  };

  const readChain = (file, content, calls, index, context) => {
    let { prefix, unknown } = context;
    const addPrefix = (expression) => {
      const value = plainString(expression);
      if (value === undefined) unknown = true;
      else prefix = joinPaths(prefix, value);
    };
    const called = (name) => calls.find((call) => call.name === name);
    calls.filter((call) => call.name === 'prefix').forEach((call) => addPrefix(call.args));

    const add = (method, path, extra = {}) => routes.push({
      method,
      path: toOpenApiPath(joinPaths(prefix, path)),
      file,
      line: lineAt(content, index),
      ...extra,
      ...(unknown ? { incomplete: true } : {})
    });

    const group = called('group');
    if (group) {
      const args = splitArguments(group.args);
      if (/^(\[|array\s*\()/.test(args[0] || '')) {
        const own = args[0].startsWith('[') ? entryOf(args[0], 'prefix') : entryOf(args[0].replace(/^array\s*/, ''), 'prefix');
        if (own) addPrefix(own);
      }
      const inner = { ...context, prefix, unknown };
      const target = args[args.length - 1] || '';
      if (/^(static\s+)?(function|fn)\b/.test(target)) {
        const bodyFrom = content.indexOf('{', group.argsAt + group.args.lastIndexOf(target) + target.search(/\bfunction\b|\bfn\b/));
        const body = target.includes('{') && insideBrackets(content, bodyFrom);
        if (body) readRange(file, content, bodyFrom + 1, body.end - 1, inner);
      } else {
        const named = namedFile(target, file);
        if (named) readFile(named, inner);
      }
      return;
    }

    for (const call of calls) {
      const args = splitArguments(call.args);
      if (HTTP_METHODS.includes(call.name) || call.name === 'any' || call.name === 'view') {
        const path = plainString(args[0]);
        if (path !== undefined) add(HTTP_METHODS.includes(call.name) ? call.name : 'get', path);
        return;
      }
      if (call.name === 'match') {
        const path = plainString(args[1]);
        const methods = stringsIn(args[0]).map((method) => method.toLowerCase()).filter((method) => HTTP_METHODS.includes(method));
        if (path !== undefined) methods.forEach((method) => add(method, path, method === 'put' && methods.includes('patch') ? { sameAs: 'patch' } : {}));
        return;
      }
      if (/^(api)?[rR]esources?$/.test(call.name)) {
        const several = /s$/.test(call.name);
        const names = several ? splitArguments(insideBrackets(args[0] || '', 0)?.text || '').map((piece) => plainString(piece.split('=>')[0])) : [plainString(args[0])];
        const list = (name) => {
          const inChain = called(name)?.args ?? (args[2]?.startsWith('[') ? entryOf(args[2], name) : undefined);
          return inChain === undefined ? undefined : stringsIn(inChain);
        };
        const parameters = called('parameters') && Object.fromEntries([...called('parameters').args.matchAll(/(['"])([^'"]+)\1\s*=>\s*(['"])([^'"]+)\3/g)].map((pair) => [pair[2], pair[4]]));
        const options = { only: list('only'), except: list('except'), parameters, shallow: Boolean(called('shallow')) };
        for (const name of names) {
          if (name === undefined) continue;
          resourceRoutes(name, options, call.name.startsWith('api')).forEach(({ method, path, sameAs }) => add(method, path, sameAs ? { sameAs } : {}));
        }
        return;
      }
    }
  };

  // The service provider or `bootstrap/app.php` says under which prefix each file is loaded.
  let apiPrefix = 'api';
  for (const file of php) {
    if (!/(^|\/)(Providers\/|bootstrap\/app\.php$)/.test(file.path)) continue;
    const content = blankComments(file.content, { line: ['//', '#'] });
    const own = content.match(/\bapiPrefix\s*:\s*(['"])([^'"\n]*)\1/);
    if (own) apiPrefix = own[2];
    readRange(file.path, content, 0, content.length, { prefix: '', unknown: false, depth: 0 });
  }

  const requiredByOthers = new Set();
  for (const [path, content] of routeFiles) {
    for (const match of content.matchAll(/\b(?:require|include)(?:_once)?\b[^;]*;|->group\(\s*(?:base_path|__DIR__)[^;]*;/g)) {
      const target = namedFile(match[0], path);
      if (target && target !== path) requiredByOthers.add(target);
    }
  }
  for (const path of routeFiles.keys()) {
    if (read.has(path) || requiredByOthers.has(path)) continue;
    const name = path.split('/').pop();
    readFile(path, { prefix: name === 'api.php' ? apiPrefix : '', unknown: name !== 'api.php' && name !== 'web.php', depth: 0 });
  }
  return routes;
};

export { readLaravelRoutes };
