import { posix as pathModule } from 'path';
import { HTTP_METHODS, lineAt, joinPaths, withoutComments, escapeRegExp } from './shared';

/**
 * Express: `app.get('/users/:id', ...)`, `router.route('/x').get(...).post(...)`, and the prefixes given
 * when a router is mounted with `app.use('/api', router)`, in the same file or required from another.
 */

const EXTENSIONS = ['.js', '.ts', '.mjs', '.cjs'];
const VERBS = [...HTTP_METHODS, 'all'];
// A quoted string; `group` is the number its opening quote takes in the whole pattern.
const string = (group) => `(['"\`])([^'"\`\\n]*)\\${group}`;

// `/users/:id(\\d+)?` -> `/users/{id}`
const toOpenApiPath = (path) => path.replace(/:([A-Za-z_]\w*)(\([^)]*\))?\??/g, '{$1}').replace(/\*/g, '{wildcard}');

// The names that hold an Express app or router in a file; `app` and `router` are assumed by convention.
const receiversOf = (content) => {
  const receivers = new Map();
  const declared = /(?:const|let|var)\s+(\w+)\s*=\s*(?:await\s+)?(express\s*\(\s*\)|(?:express\.)?Router\s*\(|new\s+(?:express\.)?Router\s*\()/g;
  for (const match of content.matchAll(declared)) {
    receivers.set(match[1], match[2].startsWith('express(') || /^express\s*\(/.test(match[2]) ? 'app' : 'router');
  }
  if (!receivers.has('app') && /\bapp\.(use|listen|get|post)\s*\(/.test(content)) receivers.set('app', 'app');
  if (!receivers.has('router') && /\brouter\.(use|get|post|put|patch|delete)\s*\(/.test(content)) receivers.set('router', 'router');
  return receivers;
};

// name -> the module it was required or imported from
const importsOf = (content) => {
  const imports = new Map();
  for (const match of content.matchAll(/(?:const|let|var)\s+(\w+)\s*=\s*require\(\s*['"]([^'"]+)['"]\s*\)/g)) imports.set(match[1], match[2]);
  for (const match of content.matchAll(/import\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)) imports.set(match[1], match[2]);
  for (const match of content.matchAll(/import\s+\*\s+as\s+(\w+)\s+from\s+['"]([^'"]+)['"]/g)) imports.set(match[1], match[2]);
  for (const match of content.matchAll(/(?:import|const|let|var)\s*\{([^}]+)\}\s*(?:from|=\s*require\()\s*['"]([^'"]+)['"]/g)) {
    for (const piece of match[1].split(',')) {
      const name = piece.trim().split(/\s+as\s+|\s*:\s*/).pop();
      if (name) imports.set(name, match[2]);
    }
  }
  return imports;
};

const resolveModule = (fromFile, specifier, known) => {
  if (!specifier.startsWith('.')) return null;
  const base = pathModule.normalize(pathModule.join(pathModule.dirname(fromFile), specifier));
  const candidates = [base, ...EXTENSIONS.map((ext) => `${base}${ext}`), ...EXTENSIONS.map((ext) => `${base}/index${ext}`)];
  // `./users.js` written in TypeScript sources points at `users.ts`.
  if (/\.js$/.test(base)) candidates.push(base.replace(/\.js$/, '.ts'));
  return candidates.find((candidate) => known.has(candidate)) || null;
};

// The text inside the parentheses that open at `open`, or null when they never close.
const argumentsAt = (content, open) => {
  let depth = 0;
  for (let i = open; i < content.length && i < open + 4000; i++) {
    if (content[i] === '(') depth++;
    else if (content[i] === ')' && --depth === 0) return { args: content.slice(open + 1, i), end: i + 1 };
  }
  return null;
};

// `.use(...)` calls chained onto a router as it is made: `const api = Router().use(a).use('/b', b)` and
// `export default Router().use('/api', api)`, whose router has no name and is taken as the file's own.
const chainedMountsOf = (content) => {
  const mounts = [];
  const creation = /(?:(?:const|let|var)\s+(\w+)\s*=|export\s+default)\s*(?:new\s+)?(?:express\.)?(?:Router|express)\s*\(/g;
  for (const match of content.matchAll(creation)) {
    const created = argumentsAt(content, match.index + match[0].length - 1);
    if (!created) continue;
    let rest = created.end;
    for (;;) {
      const next = content.slice(rest).match(/^\s*\.use\s*\(/);
      if (!next) break;
      const call = argumentsAt(content, rest + next[0].length - 1);
      if (!call) break;
      mounts.push({ receiver: match[1] || 'default', args: call.args });
      rest = call.end;
    }
  }
  return mounts;
};

const readExpressRoutes = (files) => {
  const sources = files.filter((file) => EXTENSIONS.some((ext) => file.path.endsWith(ext)) && !/\.d\.ts$/.test(file.path));
  const known = new Set(sources.map((file) => file.path));

  // `file#name` of a router -> where it is mounted: the node that mounts it and the prefix it gives.
  const mounts = new Map();
  const found = [];

  for (const file of sources) {
    if (!/express|Router/.test(file.content)) continue;
    const content = withoutComments(file.content);
    if (!/express|Router/.test(content)) continue;
    const receivers = receiversOf(content);
    if (!receivers.size) continue;
    const imports = importsOf(content);
    const names = [...receivers.keys()].map(escapeRegExp).join('|');

    const mount = (receiver, prefix, mounted) => {
      const inlineRequire = mounted.match(/require\(\s*['"]([^'"]+)['"]\s*\)/);
      const lastName = mounted.replace(/\([^)]*\)/g, '').split(',').pop().trim().match(/^(\w+)/)?.[1];
      const parent = `${file.path}#${receiver}`;

      if (inlineRequire) {
        const target = resolveModule(file.path, inlineRequire[1], known);
        if (target) mounts.set(`${target}#*`, { parent, prefix });
      } else if (lastName && receivers.has(lastName) && lastName !== receiver) {
        mounts.set(`${file.path}#${lastName}`, { parent, prefix });
      } else if (lastName && imports.has(lastName)) {
        const target = resolveModule(file.path, imports.get(lastName), known);
        if (target) mounts.set(`${target}#*`, { parent, prefix });
      }
    };

    const mountPattern = new RegExp(`\\b(${names})\\.use\\(\\s*(?:${string(2)}\\s*,)?([^;]*?)\\)\\s*;?\\s*(?:\\n|$)`, 'g');
    for (const match of content.matchAll(mountPattern)) mount(match[1], match[3] || '', match[4]);

    for (const chained of chainedMountsOf(content)) {
      const prefixed = chained.args.match(new RegExp(`^\\s*${string(1)}\\s*,([\\s\\S]*)$`));
      mount(chained.receiver, prefixed ? prefixed[2] : '', prefixed ? prefixed[3] : chained.args);
    }

    const add = (receiver, verb, path, index) => {
      if (path !== '' && !/^[/*]/.test(path)) return;
      found.push({ node: `${file.path}#${receiver}`, kind: receivers.get(receiver), file: file.path, verb, path, line: lineAt(content, index) });
    };

    const routePattern = new RegExp(`\\b(${names})\\.(${VERBS.join('|')})\\(\\s*${string(3)}\\s*,`, 'g');
    for (const match of content.matchAll(routePattern)) add(match[1], match[2], match[4], match.index);

    const chainPattern = new RegExp(`\\b(${names})\\.route\\(\\s*${string(2)}\\s*\\)`, 'g');
    for (const match of content.matchAll(chainPattern)) {
      const rest = content.slice(match.index + match[0].length, match.index + match[0].length + 4000);
      const end = rest.search(/;\s*(\n|$)/);
      const chain = end === -1 ? rest : rest.slice(0, end);
      for (const verb of chain.matchAll(new RegExp(`\\.(${VERBS.join('|')})\\(`, 'g'))) add(match[1], verb[1], match[3], match.index);
    }
  }

  // The whole prefix of a router: its own mount, then the mount of whoever mounts it, and so on.
  const prefixOf = (node, depth = 0) => {
    const mount = mounts.get(node) || mounts.get(`${node.split('#')[0]}#*`);
    if (!mount || depth > 8) return { prefix: '', mounted: Boolean(mount) };
    return { prefix: joinPaths(prefixOf(mount.parent, depth + 1).prefix, mount.prefix), mounted: true };
  };

  const routes = [];
  for (const { node, kind, file, verb, path, line } of found) {
    const { prefix, mounted } = prefixOf(node);
    const methods = verb === 'all' ? ['get'] : [verb];
    for (const method of methods) {
      routes.push({
        method,
        path: toOpenApiPath(joinPaths(prefix, path)),
        file,
        line,
        // A router nobody was seen mounting may have a prefix this reader could not find.
        ...(kind === 'router' && !mounted ? { incomplete: true } : {})
      });
    }
  }
  return routes;
};

export { readExpressRoutes };
