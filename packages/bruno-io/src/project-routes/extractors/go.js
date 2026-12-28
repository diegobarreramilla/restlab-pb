import { HTTP_METHODS, lineAt, joinPaths, blankComments, insideBrackets, splitArguments, plainString } from './shared';

/**
 * Go: Gin, Echo, Fiber, Chi, Gorilla Mux and `net/http`. All of them register routes on a value that is
 * grouped, mounted and handed to other functions, so each such value is followed to the prefix it carries.
 */

const LIBRARY = /"(?:github\.com\/gin-gonic\/gin|github\.com\/labstack\/echo(?:\/v\d+)?|github\.com\/gofiber\/fiber(?:\/v\d+)?|github\.com\/go-chi\/chi(?:\/v\d+)?|github\.com\/gorilla\/mux|net\/http)"/;
const NEW_ROUTER = /^(?:gin\.(?:Default|New)|echo\.New|fiber\.New|chi\.(?:NewRouter|NewMux)|mux\.NewRouter|http\.NewServeMux)\s*\(/;
const ROUTER_TYPE = '(?:\\*?gin\\.(?:Engine|RouterGroup|IRouter|IRoutes)|\\*?echo\\.(?:Echo|Group)|\\*?fiber\\.(?:App|Group|Router)|\\*?chi\\.(?:Mux|Router)|\\*?mux\\.Router|\\*?http\\.ServeMux)';
const METHOD_NAMES = HTTP_METHODS.flatMap((method) => [method.toUpperCase(), method[0].toUpperCase() + method.slice(1)]);
const EXPRESSION = '[A-Za-z_]\\w*(?:\\.[A-Za-z_]\\w*)*?';

const toOpenApiPath = (path) => path
  .replace(/\{(\w+)\.\.\.\}/g, '{wildcard}')
  .replace(/\{\$\}/g, '')
  .replace(/\{(\w+):(?:[^{}]|\{[^{}]*\})*\}/g, '{$1}')
  .replace(/:([A-Za-z_]\w*)(?:<[^>]*>)?\??/g, '{$1}')
  .replace(/(^|\/)(?:\*\w*|\+)/g, '$1{wildcard}');

const folderOf = (path) => path.split('/').slice(0, -1).join('/');

const readGoRoutes = (files) => {
  const goFiles = files.filter((file) => file.path.endsWith('.go') && !file.path.endsWith('_test.go'));
  if (!goFiles.some((file) => LIBRARY.test(file.content))) return [];

  const sources = goFiles
    .map((file) => ({
      path: file.path,
      folder: folderOf(file.path),
      // `r.With(auth).Get(...)` and `r.StrictSlash(true)` stay on the same router, with the same prefix.
      content: blankComments(file.content).replace(/\.(?:With|StrictSlash|UseEncodedPath|SkipClean)\((?:[^()\n]|\([^()\n]*\))*\)/g, (text) => ' '.repeat(text.length))
    }))
    .map((file) => ({ ...file, usesLibrary: LIBRARY.test(file.content) }));
  if (!sources.some((file) => file.usesLibrary)) return [];

  // A node is a router value: `parents` says where its paths hang, each with the prefix it adds there.
  const newNode = (known = true) => ({ parents: [], known, unsure: false });
  const attach = (node, parent, prefix = '', unknown = false) => {
    if (node && parent && node !== parent) node.parents.push({ parent, prefix, unknown });
  };

  const byFolder = new Map();
  for (const { folder, content } of sources) {
    if (!byFolder.has(folder)) byFolder.set(folder, []);
    byFolder.get(folder).push(content);
  }
  const constantsByFolder = new Map();
  const constantsOf = (folder) => {
    if (constantsByFolder.has(folder)) return constantsByFolder.get(folder);
    const constants = new Map();
    for (const content of byFolder.get(folder)) {
      for (const match of content.matchAll(/^[ \t]*(?:(?:const|var)[ \t]+)?(\w+)(?:[ \t]+string)?[ \t]*=[ \t]*("[^"\n]*"|`[^`\n]*`)[ \t]*$/gm)) constants.set(match[1], plainString(match[2]));
    }
    constantsByFolder.set(folder, constants);
    return constants;
  };
  // `routes.Users`: the constant `Users` of the package `routes`, wherever its folder is.
  const constantOfPackage = (expression) => {
    const [, packageName, name] = expression.match(/^(\w+)\.(\w+)$/) || [];
    if (!packageName) return undefined;
    const home = [...byFolder.keys()].find((folder) => folder.endsWith(`/${packageName}`) && constantsOf(folder).has(name));
    return home && constantsOf(home).get(name);
  };
  const textOf = (expression, folder) => {
    let text = '';
    for (const piece of String(expression ?? '').split(/\s*\+\s*(?=["`\w])/)) {
      const value = plainString(piece) ?? constantsOf(folder).get(piece.trim()) ?? constantOfPackage(piece.trim());
      if (value === undefined) return undefined;
      text += value;
    }
    return text;
  };

  const functions = [];
  const fields = new Map();
  for (const file of sources) {
    const { content, folder } = file;
    for (const match of content.matchAll(/^func[ \t]*(\([^)]*\))?[ \t]*(\w+)[ \t]*(?:\[[^\]]*\])?\(/gm)) {
      const parameters = insideBrackets(content, match.index + match[0].length - 1);
      const open = parameters ? content.slice(parameters.end).match(/^[^\n]*?\{(?=[ \t]*(?:\n|[^}\n]*\}?[ \t]*(?:\n|$)))/) : null;
      const from = open ? parameters.end + open[0].length - 1 : -1;
      const body = open && insideBrackets(content, from);
      if (!body) continue;
      const result = open[0].slice(0, -1);
      const routers = new Map();
      let position = 0;
      const pieces = splitArguments(parameters.text);
      pieces.forEach((piece, index) => {
        // `a, b *gin.RouterGroup`: a name without a type takes the next one.
        const type = pieces.slice(index).find((other) => /\s/.test(other)) || '';
        if (new RegExp(`\\s${ROUTER_TYPE}$`).test(type)) routers.set(piece.split(/\s+/)[0], { index: position, node: newNode(false) });
        position++;
      });
      functions.push({
        file, name: match[2], receiver: match[1]?.match(/(\w+)(?:\[[^\]]*\])?\s*\)$/)?.[1], routers, from: from + 1, end: body.end - 1,
        returnsRouter: new RegExp(ROUTER_TYPE).test(result) || /\bhttp\.Handler\b/.test(result), result: newNode(false), scope: new Map()
      });
    }
    for (const match of content.matchAll(/^type[ \t]+\w+[ \t]+struct[ \t]*\{/gm)) {
      const inside = insideBrackets(content, match.index + match[0].length - 1);
      for (const field of (inside?.text || '').matchAll(new RegExp(`^[ \\t]*(\\w+)[ \\t]+${ROUTER_TYPE}`, 'gm'))) fields.set(`${folder}#${field[1]}`, newNode(false));
    }
  }

  const packageScope = new Map();
  const defaultMux = newNode();
  const found = [];
  const calls = [];

  const functionsByName = new Map();
  for (const fn of functions) {
    if (!functionsByName.has(fn.name)) functionsByName.set(fn.name, []);
    functionsByName.get(fn.name).push(fn);
  }

  // The functions a call may reach. `sure` is false when the code does not say which of several it is.
  const reached = (expression, fn, wants) => {
    const parts = expression.split('.');
    const name = parts.pop();
    const candidates = (functionsByName.get(name) || []).filter(wants);
    if (!parts.length) return { targets: candidates.filter((other) => other.file.folder === fn.file.folder), sure: true };
    const qualifier = parts[parts.length - 1];
    const inPackage = candidates.filter((other) => !other.receiver && (other.file.folder.split('/').pop() === qualifier || new RegExp(`^package[ \\t]+${qualifier}\\b`, 'm').test(other.file.content)));
    if (inPackage.length) return { targets: inPackage, sure: true };
    const methods = candidates.filter((other) => other.receiver);
    if (methods.length <= 1) return { targets: methods, sure: true };
    const body = fn.file.content.slice(fn.from, fn.end);
    const type = body.match(new RegExp(`\\b${qualifier}\\s*(?::=|=)\\s*&?(?:\\w+\\.)?(?:New)?(\\w+)\\s*[({]`))?.[1];
    const typed = type ? methods.filter((other) => other.receiver.toLowerCase() === type.toLowerCase()) : [];
    return typed.length ? { targets: typed, sure: typed.length === 1 } : { targets: methods, sure: false };
  };

  const walk = (fn) => {
    const { content, folder } = fn.file;
    const usesHttp = /"net\/http"/.test(content);
    const closures = [];

    const resolve = (expression, at) => {
      const closure = closures.filter((candidate) => candidate.name === expression && candidate.from <= at && at < candidate.end).pop();
      if (closure) return closure.node;
      if (fn.scope.has(expression)) return fn.scope.get(expression);
      if (fn.routers.has(expression)) return fn.routers.get(expression).node;
      if (expression === 'http' && usesHttp) return defaultMux;
      if (packageScope.has(`${folder}#${expression}`)) return packageScope.get(`${folder}#${expression}`);
      const field = expression.includes('.') && expression.split('.').pop();
      return field ? fields.get(`${folder}#${field}`) || null : null;
    };

    /** The router an expression gives, when it is one: a name, a new router, a group of another or a call. */
    const evaluate = (expression, at) => {
      const text = expression.trim();
      if (NEW_ROUTER.test(text)) return newNode();
      if (new RegExp(`^${EXPRESSION}$`).test(text)) return resolve(text, at);
      const grouped = text.match(new RegExp(`^(${EXPRESSION})\\s*\\.(Group|PathPrefix|Host|Route|NewRoute)\\(`));
      const base = grouped && resolve(grouped[1], at);
      if (base) {
        const inside = insideBrackets(text, grouped[0].length - 1);
        const rest = text.slice(inside?.end ?? text.length);
        if (grouped[2] === 'PathPrefix' && !/\.Subrouter\(/.test(rest)) return null;
        const first = splitArguments(inside?.text || '')[0];
        const usesPath = grouped[2] !== 'Host' && grouped[2] !== 'NewRoute';
        const prefix = usesPath && first ? textOf(first, folder) : '';
        const node = newNode();
        attach(node, base, prefix ?? '', prefix === undefined);
        const chained = rest.match(/^\s*\.(Group|PathPrefix)\(/);
        if (chained) {
          const more = textOf(splitArguments(insideBrackets(rest, chained[0].length - 1)?.text || '')[0], folder);
          const last = newNode();
          attach(last, node, more ?? '', more === undefined);
          return last;
        }
        return node;
      }
      const called = text.match(/^([\w.]+)\(/);
      if (called) {
        const { targets } = reached(called[1], fn, (other) => other.returnsRouter);
        if (targets.length !== 1) return null;
        const node = newNode(false);
        attach(node, targets[0].result);
        return node;
      }
      return null;
    };

    // Where a router that is mounted really starts: the one its names and calls lead to.
    const mount = (child, parent, prefix, unknown) => calls.push(() => {
      let origin = child;
      for (let steps = 0; steps < 10 && origin.parents.length === 1 && origin.parents[0].prefix === '' && origin.parents[0].parent !== parent; steps++) origin = origin.parents[0].parent;
      if (origin !== parent) attach(origin, parent, prefix, unknown);
    });

    const add = (node, method, path, index, handler) => {
      if (path === undefined || (path !== '' && !/^[/*{+]/.test(path))) return;
      const name = handler?.match(/(\w+)\)?$/)?.[1];
      found.push({ node, method, path, file: fn.file.path, line: lineAt(content, index), ...(name && name !== 'func' ? { name } : {}) });
    };

    const steps = [];
    const body = content.slice(fn.from, fn.end);
    const each = (pattern, run) => {
      for (const match of body.matchAll(pattern)) steps.push({ index: fn.from + match.index, run: () => run(match, fn.from + match.index) });
    };
    const argumentsOf = (match, index) => insideBrackets(content, index + match[0].length - 1);

    // `x := ...`, `s.router = ...`
    each(new RegExp(`(?<![\\w.])(${EXPRESSION})(?:[ \\t]*,[ \\t]*\\w+)*[ \\t]*:?=[ \\t]*(?=[A-Za-z_])`, 'g'), (match, index) => {
      const from = index + match[0].length;
      let end = from;
      while (end < fn.end && content[end] !== '\n' && content[end] !== ';') end = /[([{]/.test(content[end]) ? insideBrackets(content, end)?.end ?? fn.end : end + 1;
      const node = evaluate(content.slice(from, end), index);
      if (!node) return;
      const field = match[1].includes('.') && fields.get(`${folder}#${match[1].split('.').pop()}`);
      if (field) attach(field, node);
      else fn.scope.set(match[1], node);
    });
    // `&Server{router: gin.Default()}`
    each(/(?<![\w.])(\w+):[ \t]*(?=[A-Za-z_])/g, (match, index) => {
      const field = fields.get(`${folder}#${match[1]}`);
      if (!field) return;
      const node = evaluate(splitArguments(content.slice(index + match[0].length, content.indexOf('\n', index)))[0]?.replace(/[},]+$/, '') || '', index);
      if (node) attach(field, node);
    });
    // `r.Route("/users", func(r chi.Router) { ... })`
    each(new RegExp(`(?<![\\w.])(${EXPRESSION})\\s*\\.(Route|Group)\\(\\s*(?:([^,()\\n]+),\\s*)?func\\((\\w+) ${ROUTER_TYPE}\\)\\s*\\{`, 'g'), (match, index) => {
      const parent = resolve(match[1], index);
      const from = index + match[0].length;
      const inside = insideBrackets(content, from - 1);
      if (!inside) return;
      const node = newNode(Boolean(parent));
      const prefix = match[3] ? textOf(match[3], folder) : '';
      attach(node, parent, prefix ?? '', prefix === undefined);
      closures.push({ name: match[4], from, end: inside.end, node: parent ? node : null });
    });
    // `r.Mount("/admin", adminRouter())`, `app.Use("/api", api)`
    each(new RegExp(`(?<![\\w.])(${EXPRESSION})\\s*\\.(Mount|Use)\\(`, 'g'), (match, index) => {
      const parent = resolve(match[1], index);
      const args = splitArguments(argumentsOf(match, index)?.text || '');
      if (!parent || args.length < 2) return;
      const child = evaluate(args[args.length - 1], index);
      const prefix = textOf(args[0], folder);
      if (child) mount(child, parent, prefix ?? '', prefix === undefined);
    });
    // `r.GET("/users", list)`
    each(new RegExp(`(?<![\\w.])(${EXPRESSION})\\s*\\.(${METHOD_NAMES.join('|')}|Any|All)\\(`, 'g'), (match, index) => {
      const node = resolve(match[1], index);
      const args = splitArguments(argumentsOf(match, index)?.text || '');
      if (!node || node === defaultMux || args.length < 2) return;
      add(node, HTTP_METHODS.includes(match[2].toLowerCase()) ? match[2].toLowerCase() : 'get', textOf(args[0], folder), index, args[args.length - 1]);
    });
    // `r.Handle("GET", "/x", h)`, `r.Method("GET", "/x", h)`, `e.Add("GET", "/x", h)`, `e.Match([]string{"GET"}, "/x", h)`
    each(new RegExp(`(?<![\\w.])(${EXPRESSION})\\s*\\.(Handle|Method|MethodFunc|Add|Match)\\(`, 'g'), (match, index) => {
      const node = resolve(match[1], index);
      const args = splitArguments(argumentsOf(match, index)?.text || '');
      if (!node || args.length < 3) return;
      const methods = [...args[0].matchAll(/"([A-Z]+)"|\bhttp\.Method(\w+)/g)].map((method) => (method[1] || method[2]).toLowerCase()).filter((method) => HTTP_METHODS.includes(method));
      methods.forEach((method) => add(node, method, textOf(args[1], folder), index, args[args.length - 1]));
    });
    // `mux.HandleFunc("GET /users/{id}", h)`, `r.HandleFunc("/users", h).Methods("GET", "POST")`
    each(new RegExp(`(?<![\\w.])(${EXPRESSION})\\s*\\.(HandleFunc|Handle)\\(`, 'g'), (match, index) => {
      const node = resolve(match[1], index);
      const inside = argumentsOf(match, index);
      const args = splitArguments(inside?.text || '');
      if (!node || args.length !== 2) return;
      const pattern = textOf(args[0], folder)?.match(/^(?:([A-Z]+)[ \t]+)?[^/\s]*(\/.*)?$/);
      if (!pattern?.[2]) return;

      const stripped = args[1].match(/^http\.StripPrefix\(/) && splitArguments(insideBrackets(args[1], args[1].indexOf('('))?.text || '');
      const mounted = evaluate(stripped ? stripped[1] || '' : args[1], index);
      if (mounted) {
        const prefix = stripped ? textOf(stripped[0], folder) : '';
        mount(mounted, node, prefix ?? '', prefix === undefined);
        return;
      }
      if (/\bhttp\.FileServer\b|\bpromhttp\./.test(args[1])) return;
      const listed = content.slice(inside.end).match(/^(?:\s*\.(?!Methods\b)\w+\([^()]*\))*\s*\.Methods\(([^)]*)\)/)?.[1];
      const methods = listed ? [...listed.matchAll(/"([A-Za-z]+)"|\bhttp\.Method(\w+)/g)].map((method) => (method[1] || method[2]).toLowerCase()) : [(pattern[1] || 'get').toLowerCase()];
      methods.filter((method) => HTTP_METHODS.includes(method)).forEach((method) => add(node, method, pattern[2], index, args[1]));
    });
    // `users.Register(api)`: the function's own router is the one it is given.
    each(/(?<![\w.])([A-Za-z_]\w*(?:\.\w+)*)\(/g, (match, index) => {
      const { targets, sure } = reached(match[1], fn, (other) => other.routers.size > 0);
      if (!targets.length) return;
      const args = splitArguments(argumentsOf(match, index)?.text || '');
      for (const target of targets) {
        for (const parameter of target.routers.values()) {
          const node = args[parameter.index] && evaluate(args[parameter.index], index);
          if (!node) continue;
          attach(parameter.node, node);
          if (!sure) parameter.node.unsure = true;
        }
      }
    });
    each(/\breturn[ \t]+([^\n]+)/g, (match, index) => {
      const node = fn.returnsRouter && evaluate(match[1].split(/,\s*(?:nil|err)\b/)[0], index);
      if (node) attach(fn.result, node);
    });

    steps.sort((a, b) => a.index - b.index).forEach((step) => step.run());
  };

  for (const { content, folder } of sources) {
    for (const match of content.matchAll(/^var[ \t]+(\w+)[ \t]*(?:[^=\n]+)?=[ \t]*(?=(?:gin|echo|fiber|chi|mux|http)\.New|gin\.Default)/gm)) {
      if (NEW_ROUTER.test(content.slice(match.index + match[0].length))) packageScope.set(`${folder}#${match[1]}`, newNode());
    }
    for (const match of content.matchAll(new RegExp(`^var[ \\t]+(\\w+)[ \\t]+${ROUTER_TYPE}[ \\t]*$`, 'gm'))) packageScope.set(`${folder}#${match[1]}`, newNode());
  }
  const routerFunctions = new Set(functions.filter((fn) => fn.returnsRouter || fn.routers.size).map((fn) => fn.name));
  const callsRouterFunction = (fn) => {
    for (const [, name] of fn.file.content.slice(fn.from, fn.end).matchAll(/\b(\w+)\(/g)) if (routerFunctions.has(name)) return true;
    return false;
  };
  functions.filter((fn) => fn.file.usesLibrary || fn.routers.size || fn.returnsRouter || callsRouterFunction(fn)).forEach(walk);
  calls.forEach((run) => run());

  /** Every whole prefix a router ends up with; more than one when it is handed out more than once. */
  const prefixesOf = (node, depth = 0) => {
    if (!node.parents.length || depth > 12) return [{ prefix: '', unknown: !node.known || node.unsure }];
    return node.parents.flatMap(({ parent, prefix, unknown }) =>
      prefixesOf(parent, depth + 1).map((above) => ({ prefix: joinPaths(above.prefix, prefix), unknown: above.unknown || unknown || node.unsure })));
  };

  const routes = [];
  const seen = new Set();
  for (const { node, method, path, ...rest } of found) {
    for (const { prefix, unknown } of prefixesOf(node).slice(0, 20)) {
      const full = joinPaths(toOpenApiPath(joinPaths(prefix, path)));
      const key = `${method} ${full} ${rest.file}:${rest.line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      routes.push({ method, path: full, ...rest, ...(unknown ? { incomplete: true } : {}) });
    }
  }
  return routes;
};

export { readGoRoutes };
