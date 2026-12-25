import { HTTP_METHODS, joinPaths, blankComments, insideBrackets, splitArguments, plainString, singular } from './shared';

/**
 * Ruby on Rails: the routes `config/routes.rb` declares, with its resources, namespaces, scopes and
 * concerns, and the files it draws from `config/routes/`.
 */

const ROUTES_FILE = /^((?:.*\/)?)config\/routes\.rb$/;
const VERBS = ['get', 'post', 'put', 'patch', 'delete', 'options'];

const RESOURCES = [
  { action: 'index', method: 'get', on: 'collection' },
  { action: 'create', method: 'post', on: 'collection' },
  { action: 'new', method: 'get', on: 'collection', path: 'new', page: true },
  { action: 'edit', method: 'get', on: 'member', path: 'edit', page: true },
  { action: 'show', method: 'get', on: 'member' },
  { action: 'update', method: 'patch', on: 'member' },
  { action: 'update', method: 'put', on: 'member', sameAs: 'patch' },
  { action: 'destroy', method: 'delete', on: 'member' }
];

// What `devise_for :users` adds, by the module of the model that asks for it.
const DEVISE = [
  { controller: 'sessions', module: 'database_authenticatable', routes: [
    { method: 'get', path: 'sign_in', page: true }, { method: 'post', path: 'sign_in' }, { method: 'delete', path: 'sign_out' }
  ] },
  { controller: 'registrations', module: 'registerable', routes: [
    { method: 'get', path: 'sign_up', page: true }, { method: 'get', path: 'edit', page: true }, { method: 'get', path: 'cancel', page: true },
    { method: 'post', path: '' }, { method: 'patch', path: '' }, { method: 'put', path: '', sameAs: 'patch' }, { method: 'delete', path: '' }
  ] },
  { controller: 'passwords', module: 'recoverable', routes: [
    { method: 'get', path: 'password/new', page: true }, { method: 'get', path: 'password/edit', page: true },
    { method: 'post', path: 'password' }, { method: 'patch', path: 'password' }, { method: 'put', path: 'password', sameAs: 'patch' }
  ] },
  { controller: 'confirmations', module: 'confirmable', optional: true, routes: [
    { method: 'get', path: 'confirmation/new', page: true }, { method: 'get', path: 'confirmation' }, { method: 'post', path: 'confirmation' }
  ] },
  { controller: 'unlocks', module: 'lockable', optional: true, routes: [
    { method: 'get', path: 'unlock/new', page: true }, { method: 'get', path: 'unlock' }, { method: 'post', path: 'unlock' }
  ] }
];

const nameOf = (expression = '') => expression.match(/^:(\w+)$/)?.[1] ?? plainString(expression);
const namesIn = (text = '') => {
  const words = text.match(/^%[iw][[({](.*)[\])}]$/s);
  if (words) return words[1].trim().split(/\s+/);
  return [...text.matchAll(/:(\w+)|(['"])([^'"\n]*)\2/g)].map((match) => match[1] ?? match[3]);
};

// `(.:format)` and other optional parts are left out; `:id` and `*path` become OpenAPI parameters.
const toOpenApiPath = (path) => {
  let plain = path;
  while (/\([^()]*\)/.test(plain)) plain = plain.replace(/\([^()]*\)/g, '');
  return plain.replace(/:(\w+)/g, '{$1}').replace(/\*\w+/g, '{wildcard}');
};

/** The statements of a file as a tree: what stands between `do` and its `end` is inside the statement. */
const statementsOf = (source) => {
  const content = blankComments(source.replace(/^=begin[\s\S]*?^=end/gm, (block) => block.replace(/[^\n]/g, ' ')), { line: ['#'], block: false });
  const root = { children: [] };
  const open = [root];
  const lines = content.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    let text = lines[i].trim();
    if (!text) continue;
    // A statement goes on while a bracket is open or the line ends in a comma.
    const isOpen = () => /[,\\]$/.test(text) || (/[([]/.test(text) && [...text.matchAll(/[([]/g)].some((bracket) => insideBrackets(`${text}`, bracket.index) === null));
    while (isOpen() && i + 1 < lines.length && i + 1 - line < 40) text = `${text.replace(/\\$/, '')} ${lines[++i].trim()}`;

    if (/^(end|\})\s*$/.test(text)) {
      if (open.length > 1) open.pop();
      continue;
    }
    const block = text.match(/^(.*?)\s*(?:\bdo|\{)\s*(?:\|[^|]*\|)?$/s);
    const statement = { text: block ? block[1] : text, line, children: [] };
    open[open.length - 1].children.push(statement);
    if (/^(else|elsif|when|rescue|ensure)\b/.test(text)) continue;
    if (block || /^(if|unless|case|begin|def|class|module|while)\b/.test(text)) open.push(statement);
  }
  return root.children;
};

// `resources :users, only: [:index], path: 'people'` -> its name, plain arguments and options
const parseStatement = (text) => {
  const match = text.match(/^([a-z_]\w*[?!]?)\s*(\(?)([\s\S]*)$/);
  if (!match) return null;
  const inside = match[2] ? insideBrackets(text, text.indexOf('('))?.text : match[3].replace(/\s+(?:if|unless)\s+[^,]*$/, '');
  const plain = [];
  const options = {};
  for (const piece of splitArguments(inside ?? match[3])) {
    const option = piece.match(/^(\w+):\s*([\s\S]+)$/) || piece.match(/^:(\w+)\s*=>\s*([\s\S]+)$/);
    const target = option ? null : piece.match(/^((['"])[^'"\n]*\2|:\w+)\s*=>\s*([\s\S]+)$/);
    if (option) options[option[1]] = option[2].trim();
    else plain.push(target ? target[1] : piece);
  }
  return { name: match[1], plain, options };
};

const readRailsRoutes = (files) => {
  const routes = [];

  for (const file of files) {
    const root = file.path.match(ROUTES_FILE)?.[1];
    if (root === undefined || !/\broutes\.draw\b/.test(file.content)) continue;
    const apiOnly = files.some((other) => other.path === `${root}config/application.rb` && /^\s*config\.api_only\s*=\s*true/m.test(other.content));
    const concerns = new Map();

    const evaluate = (statements, context) => statements.forEach((statement) => evaluateOne(statement, context));

    const evaluateOne = (statement, context) => {
      const parsed = parseStatement(statement.text);
      if (!parsed || context.depth > 30) return;
      const { name, plain, options } = parsed;
      const inner = { ...context, depth: context.depth + 1 };
      const add = (method, path, extra = {}) => routes.push({
        method,
        path: toOpenApiPath(path),
        file: context.file,
        line: statement.line,
        ...extra,
        ...(context.unknown ? { incomplete: true } : {})
      });
      const replayConcerns = (names, within) => names.forEach((concern) => evaluate(concerns.get(concern) || [], within));

      if (name === 'resources' || name === 'resource') {
        const isSingle = name === 'resource';
        const only = options.only && namesIn(options.only);
        const except = options.except && namesIn(options.except);
        for (const resource of plain.map(nameOf).filter(Boolean)) {
          const parameter = options.param ? nameOf(options.param) : 'id';
          const own = options.path ? plainString(options.path) : resource;
          const collection = joinPaths(context.prefix, own ?? resource);
          const shallow = context.shallow || options.shallow === 'true';
          const memberBase = shallow && context.shallowPrefix !== undefined ? joinPaths(context.shallowPrefix, own ?? resource) : collection;
          const member = isSingle ? collection : `${memberBase}/{${parameter}}`;
          const paths = { collection, member };
          for (const { action, method, on, path, page, sameAs } of RESOURCES) {
            if ((page && apiOnly) || (isSingle && action === 'index') || (only && !only.includes(action)) || except?.includes(action)) continue;
            add(method, joinPaths(paths[on], path || ''), { name: `${resource}#${action}`, ...(sameAs ? { sameAs } : {}) });
          }
          const nestedParameter = parameter === 'id' ? `${singular(resource)}_id` : `${singular(resource)}_${parameter}`;
          const nested = isSingle ? collection : `${memberBase}/{${nestedParameter}}`;
          const within = { ...inner, prefix: nested, collection, member, shallow, shallowPrefix: shallow ? (context.shallowPrefix ?? context.prefix) : undefined };
          evaluate(statement.children, within);
          if (options.concerns) replayConcerns(namesIn(options.concerns), within);
        }
        return;
      }

      if (name === 'member' || name === 'collection') {
        evaluate(statement.children, { ...inner, prefix: context[name] ?? context.prefix, inside: name });
        return;
      }
      if (name === 'namespace' || name === 'scope') {
        const first = nameOf(plain[0]);
        const given = options.path !== undefined ? plainString(options.path) : first;
        const isUnknown = given === undefined && (options.path !== undefined || plain.length > 0);
        evaluate(statement.children, { ...inner, prefix: joinPaths(context.prefix, given || ''), unknown: context.unknown || isUnknown });
        return;
      }
      if (name === 'concern') {
        concerns.set(nameOf(plain[0]), statement.children);
        return;
      }
      if (name === 'concerns') {
        replayConcerns(plain.flatMap(namesIn), inner);
        return;
      }
      if (name === 'draw') {
        const drawn = files.find((other) => other.path === `${root}config/routes/${nameOf(plain[0])}.rb`);
        if (drawn) evaluate(statementsOf(drawn.content), { ...inner, file: drawn.path });
        return;
      }
      if (name === 'root') {
        add('get', joinPaths(context.prefix));
        return;
      }
      if (VERBS.includes(name) || name === 'match') {
        const methods = name === 'match' ? namesIn(options.via).map((method) => method.toLowerCase()).map((method) => (method === 'all' ? 'get' : method)) : [name];
        const base = options.on ? context[nameOf(options.on)] ?? context.prefix : context.prefix;
        for (const action of plain.map(nameOf).filter((value) => value !== undefined)) {
          const path = options.path ? plainString(options.path) ?? action : action;
          methods.filter((method) => HTTP_METHODS.includes(method)).forEach((method) => add(method, joinPaths(base, path), method === 'put' && methods.includes('patch') ? { sameAs: 'patch' } : {}));
        }
        return;
      }
      if (name === 'devise_for') {
        const pages = Object.fromEntries([...(options.path_names || '').matchAll(/(?:(\w+):|:(\w+)\s*=>)\s*(?:['"]([^'"]*)['"]|:(\w+))/g)].map((pair) => [pair[1] || pair[2], pair[3] ?? pair[4]]));
        const skipped = options.skip ? namesIn(options.skip) : [];
        const only = options.only && namesIn(options.only);
        for (const model of plain.map(nameOf).filter(Boolean)) {
          const source = files.find((other) => other.path === `${root}app/models/${singular(model)}.rb`)?.content;
          const modules = source?.match(/^\s*devise\s+((?::\w+[^\n]*,\s*\n\s*)*[^\n]+)/m)?.[1];
          const start = joinPaths(context.prefix, (options.path && plainString(options.path)) ?? model);
          for (const { controller, module, optional, routes: own } of DEVISE) {
            const isUsed = modules ? modules.includes(`:${module}`) : !optional;
            if (!isUsed || skipped.includes(controller) || skipped.includes('all') || (only && !only.includes(controller))) continue;
            own.filter(({ page }) => !(page && apiOnly)).forEach(({ method, path, sameAs }) => add(method, joinPaths(start, ...path.split('/').map((piece) => pages[piece] ?? piece)), { name: `devise/${controller}`, ...(sameAs ? { sameAs } : {}) }));
          }
        }
        return;
      }
      if (['mount', 'def', 'class', 'module', 'direct', 'resolve'].includes(name)) return;
      // `constraints`, `defaults`, `authenticate`, `if`... change who may call the routes, not their paths.
      evaluate(statement.children, inner);
    };

    const start = { prefix: '', file: file.path, depth: 0, unknown: false };
    statementsOf(file.content).forEach((statement) => (/\broutes\.draw\b/.test(statement.text) ? evaluate(statement.children, start) : null));
  }
  return routes;
};

export { readRailsRoutes };
