import { HTTP_METHODS, lineAt, joinPaths, withoutComments, escapeRegExp } from './shared';

/**
 * FastAPI and Flask. Both declare routes with decorators on a named object and build prefixes by
 * including one object in another (`include_router`, `register_blueprint`), so one reader serves both.
 */

const FRAMEWORKS = {
  fastapi: {
    constructors: ['FastAPI', 'APIRouter'],
    ownPrefix: 'prefix',
    include: 'include_router',
    includePrefix: 'prefix',
    toOpenApiPath: (path) => path.replace(/\{(\w+):[^}]*\}/g, '{$1}')
  },
  flask: {
    constructors: ['Flask', 'Blueprint'],
    ownPrefix: 'url_prefix',
    include: 'register_blueprint',
    includePrefix: 'url_prefix',
    toOpenApiPath: (path) => path.replace(/<(?:[^:<>]+:)?(\w+)>/g, '{$1}')
  }
};

const STRING = `(?:[rfb]?)(['"])([^'"\\n]*)\\1`;
const keywordString = (content, keyword) => content.match(new RegExp(`\\b${keyword}\\s*=\\s*${STRING}`))?.[2];

// The text between a `(` at `open` and its matching `)`.
const argumentsAt = (content, open) => {
  let depth = 0;
  for (let i = open; i < content.length && i < open + 3000; i++) {
    if (content[i] === '(') depth++;
    else if (content[i] === ')' && --depth === 0) return content.slice(open + 1, i);
  }
  return '';
};

const moduleFile = (moduleName, fromFile, byModule) => {
  const segments = moduleName.replace(/^\.+/, '').split('.').filter(Boolean);
  const last = segments[segments.length - 1];
  if (!last) return null;
  const candidates = byModule.get(last) || [];
  if (candidates.length <= 1) return candidates[0] || null;
  // Several files share the name (`user/views.py`, `articles/views.py`): the dotted path tells them apart,
  // and among those that still match, the one closest to the importing file wins.
  const dotted = segments.join('/');
  const asModulePath = (candidate) => candidate.replace(/(\/__init__)?\.py$/, '');
  const matching = candidates.filter((candidate) => asModulePath(candidate) === dotted || asModulePath(candidate).endsWith(`/${dotted}`));
  const pool = matching.length ? matching : candidates;
  const dir = fromFile.split('/').slice(0, -1).join('/');
  return pool.find((candidate) => candidate.startsWith(dir)) || pool[0];
};

const readDecoratorRoutes = (files, framework) => {
  const { constructors, ownPrefix, include, includePrefix, toOpenApiPath } = FRAMEWORKS[framework];
  const sources = files.filter((file) => file.path.endsWith('.py'));

  const byModule = new Map();
  for (const file of sources) {
    const name = file.path.endsWith('/__init__.py') ? file.path.split('/').slice(-2, -1)[0] : file.path.split('/').pop().replace(/\.py$/, '');
    if (!byModule.has(name)) byModule.set(name, []);
    byModule.get(name).push(file.path);
  }

  // `file#name` -> its own prefix; and who includes it, with the prefix given there.
  const objects = new Map();
  const parents = new Map();
  const parsed = [];
  const relevant = new RegExp(`\\b(?:${constructors.join('|')}|${include})\\(`);

  for (const file of sources) {
    if (!relevant.test(file.content)) continue;
    const content = withoutComments(file.content, { hash: true });
    const declared = new RegExp(`^[ \\t]*(\\w+)\\s*(?::[^=\\n]+)?=\\s*(?:\\w+\\.)?(${constructors.join('|')})\\(`, 'gm');
    const names = [];
    for (const match of content.matchAll(declared)) {
      const args = argumentsAt(content, match.index + match[0].length - 1);
      objects.set(`${file.path}#${match[1]}`, keywordString(args, ownPrefix) || '');
      names.push(match[1]);
    }
    parsed.push({ file, content, names });
  }
  if (!objects.size) return [];

  const declaredIn = (filePath) => [...objects.keys()].filter((key) => key.startsWith(`${filePath}#`));

  for (const { file, content, names } of parsed) {
    // name used in this file -> { file, name } where it is declared
    const imported = new Map();
    for (const match of content.matchAll(/^[ \t]*from\s+([.\w]+)\s+import\s+\(?([^)\n]+)\)?/gm)) {
      for (const piece of match[2].split(',')) {
        const [original, alias] = piece.trim().split(/\s+as\s+/);
        if (!original) continue;
        const asObject = moduleFile(match[1], file.path, byModule);
        const asModule = moduleFile(`${match[1]}.${original}`, file.path, byModule);
        imported.set(alias || original, { objectFile: asObject, name: original, moduleFile: byModule.has(original) ? asModule : null });
      }
    }
    for (const match of content.matchAll(/^[ \t]*import\s+([.\w]+)(?:\s+as\s+(\w+))?/gm)) {
      const local = match[2] || match[1].split('.').pop();
      imported.set(local, { moduleFile: moduleFile(match[1], file.path, byModule) });
    }

    const resolve = (expression) => {
      const parts = expression.split('.');
      const name = parts.pop();
      if (!parts.length) {
        if (names.includes(name)) return `${file.path}#${name}`;
        const source = imported.get(name);
        if (source?.objectFile && objects.has(`${source.objectFile}#${source.name}`)) return `${source.objectFile}#${source.name}`;
        return null;
      }
      const moduleSource = imported.get(parts[parts.length - 1]);
      const target = moduleSource?.moduleFile || moduleFile(parts.join('.'), file.path, byModule);
      return target && objects.has(`${target}#${name}`) ? `${target}#${name}` : null;
    };

    const includePattern = new RegExp(`\\b([\\w.]+)\\.${include}\\(`, 'g');
    for (const match of content.matchAll(includePattern)) {
      const args = argumentsAt(content, match.index + match[0].length - 1);
      const child = resolve(args.split(',')[0].trim());
      const parent = resolve(match[1]) || (declaredIn(file.path).length === 1 ? declaredIn(file.path)[0] : null);
      const prefix = keywordString(args, includePrefix);
      // A prefix taken from a setting or a variable (`prefix=settings.api_prefix`) is unknown here.
      const unknownPrefix = prefix === undefined && new RegExp(`\\b${includePrefix}\\s*=`).test(args);
      if (child && child !== parent) parents.set(child, { parent, prefix: prefix || '', unknownPrefix });
    }
  }

  const prefixOf = (node, depth = 0) => {
    const own = objects.get(node) || '';
    const link = parents.get(node);
    if (!link || depth > 8) return own;
    return joinPaths(link.parent ? prefixOf(link.parent, depth + 1) : '', link.prefix, own);
  };

  const hasUnknownPrefix = (node, depth = 0) => {
    const link = parents.get(node);
    if (!link || depth > 8) return false;
    return link.unknownPrefix || (link.parent ? hasUnknownPrefix(link.parent, depth + 1) : false);
  };

  const routes = [];
  for (const { file, content, names } of parsed) {
    if (!names.length) continue;
    const receivers = names.map(escapeRegExp).join('|');
    const decorator = new RegExp(`^[ \\t]*@(${receivers})\\.(route|api_route|${HTTP_METHODS.join('|')})\\(`, 'gm');

    for (const match of content.matchAll(decorator)) {
      const open = match.index + match[0].length - 1;
      const args = argumentsAt(content, open);
      const path = args.match(new RegExp(`^\\s*${STRING}`))?.[2];
      if (path === undefined) continue;

      let methods = [match[2]];
      if (match[2] === 'route' || match[2] === 'api_route') {
        const list = args.match(/\bmethods\s*=\s*[[({]([^\])}]*)[\])}]/)?.[1];
        methods = list ? [...list.matchAll(/['"](\w+)['"]/g)].map((method) => method[1].toLowerCase()) : ['get'];
      }
      const name = content.slice(open + args.length).match(/\n[ \t]*(?:@[^\n]*\n[ \t]*)*(?:async\s+)?def\s+(\w+)/)?.[1];
      const node = `${file.path}#${match[1]}`;
      const isRoot = constructors[0] === content.match(new RegExp(`\\b${escapeRegExp(match[1])}\\s*(?::[^=\\n]+)?=\\s*(?:\\w+\\.)?(\\w+)\\(`))?.[1];

      for (const method of methods.filter((candidate) => HTTP_METHODS.includes(candidate))) {
        routes.push({
          method,
          path: toOpenApiPath(joinPaths(prefixOf(node), path)),
          file: file.path,
          line: lineAt(content, match.index),
          ...(name ? { name } : {}),
          ...((!isRoot && !parents.has(node)) || hasUnknownPrefix(node) ? { incomplete: true } : {})
        });
      }
    }
  }
  return routes;
};

const readFastApiRoutes = (files) => readDecoratorRoutes(files, 'fastapi');
const readFlaskRoutes = (files) => readDecoratorRoutes(files, 'flask');

export { readFastApiRoutes, readFlaskRoutes };
