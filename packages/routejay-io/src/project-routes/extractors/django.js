import { HTTP_METHODS, lineAt, blankComments, insideBrackets, splitArguments, plainString, escapeRegExp } from './shared';

/**
 * Django, with or without Django REST framework: the `urlpatterns` of the project, the files it includes
 * and the routers registered in them. The methods come from each view, which is looked up in the project.
 * Paths keep the slash they end with: Django answers a different address without it.
 */

const VIEW_METHODS = {
  APIView: [], GenericAPIView: [], View: [],
  ListAPIView: ['get'], RetrieveAPIView: ['get'], CreateAPIView: ['post'], DestroyAPIView: ['delete'], UpdateAPIView: ['put', 'patch'],
  ListCreateAPIView: ['get', 'post'], RetrieveUpdateAPIView: ['get', 'put', 'patch'], RetrieveDestroyAPIView: ['get', 'delete'],
  RetrieveUpdateDestroyAPIView: ['get', 'put', 'patch', 'delete'],
  TemplateView: ['get'], ListView: ['get'], DetailView: ['get'], RedirectView: ['get'],
  FormView: ['get', 'post'], CreateView: ['get', 'post'], UpdateView: ['get', 'post'], DeleteView: ['get', 'post'], LoginView: ['get', 'post'], LogoutView: ['post'],
  TokenObtainPairView: ['post'], TokenRefreshView: ['post'], TokenVerifyView: ['post'], TokenBlacklistView: ['post'], ObtainAuthToken: ['post']
};

const ACTIONS = {
  list: { method: 'get', detail: false },
  create: { method: 'post', detail: false },
  retrieve: { method: 'get', detail: true },
  update: { method: 'put', detail: true },
  partial_update: { method: 'patch', detail: true },
  destroy: { method: 'delete', detail: true }
};

const VIEWSET_ACTIONS = {
  ModelViewSet: Object.keys(ACTIONS),
  ReadOnlyModelViewSet: ['list', 'retrieve'],
  ListModelMixin: ['list'], CreateModelMixin: ['create'], RetrieveModelMixin: ['retrieve'],
  UpdateModelMixin: ['update', 'partial_update'], DestroyModelMixin: ['destroy']
};

const MAX_UNCLOSED = 20;

const blank = (text) => text.replace(/[^\n]/g, ' ');
const cleaned = (content) => blankComments(content.replace(/("""|''')[\s\S]*?\1/g, blank), { line: ['#'], block: false });
// `r'^x$'` and `u"x"` are plain strings; `f'...'` and `_('...')` are worked out while running.
const pythonString = (expression = '') => {
  let rest = expression.trim().replace(/^\(([\s\S]*)\)$/, '$1').trim();
  let text = '';
  // Strings written one after another are one string.
  do {
    const piece = rest.match(/^([rRuUbB]{0,2})((['"])(?:(?!\3)[^\\\n]|\\.)*\3)\s*/);
    if (!piece) return undefined;
    text += /r/i.test(piece[1]) ? piece[2].slice(1, -1) : plainString(piece[2]);
    rest = rest.slice(piece[0].length);
  } while (rest);
  return text;
};
const stringsIn = (text = '') => [...text.matchAll(/(['"])([^'"\n]*)\1/g)].map((match) => match[2]);
const keyword = (args, name) => args.map((arg) => arg.match(new RegExp(`^${name}\\s*=(?!=)\\s*([\\s\\S]+)$`))?.[1]).find((value) => value !== undefined);

const fromPathSyntax = (route) => route.replace(/<path:\w+>/g, '{wildcard}').replace(/<(?:\w+:)?(\w+)>/g, '{$1}');

/** `^users/(?P<pk>\d+)/$` -> `users/{pk}/`; null when the pattern says more than an OpenAPI path can. */
const fromPattern = (pattern) => {
  let path = '';
  let unnamed = 0;
  const source = pattern.replace(/^\^/, '').replace(/(\$|\\Z)$/, '');
  for (let i = 0; i < source.length;) {
    if (source[i] === '(') {
      let depth = 0;
      let end = i;
      let inClass = false;
      for (; end < source.length; end++) {
        if (source[end] === '\\') end++;
        else if (source[end] === '[') inClass = true;
        else if (source[end] === ']') inClass = false;
        else if (!inClass && source[end] === '(') depth++;
        else if (!inClass && source[end] === ')' && --depth === 0) break;
      }
      const name = source.slice(i).match(/^\(\?P<(\w+)>/)?.[1];
      if (!name && source[i + 1] === '?') return null;
      path += `{${name || (unnamed++ ? `param${unnamed}` : 'param')}}`;
      i = end + 1;
      if (/[*+?{]/.test(source[i] || '')) return null;
    } else if (source[i] === '\\') {
      if (!/[./\-_]/.test(source[i + 1] || '')) return null;
      path += source[i + 1];
      i += 2;
    } else if (source[i] === '/' && source[i + 1] === '?') {
      path += '/';
      i += 2;
    } else if (/[[\]*+?|^$.]/.test(source[i])) {
      return null;
    } else {
      path += source[i++];
    }
  }
  return path;
};

/** The decorators of the definition that starts at `index`, whose arguments can take several lines. */
const decoratorsAbove = (content, index, indentation) => {
  let start = index;
  for (let end = index; end > 0;) {
    const from = content.lastIndexOf('\n', end - 2) + 1;
    const line = content.slice(from, end);
    const isOwnLevel = line.startsWith(indentation) && /^\S/.test(line.slice(indentation.length));
    if (isOwnLevel && line[indentation.length] === '@') start = from;
    else if (isOwnLevel ? line[indentation.length] !== ')' : !/^[ \t]/.test(line) || !line.startsWith(indentation)) break;
    end = from;
  }
  return content.slice(start, index);
};

const readDjangoRoutes = (files) => {
  const sources = new Map(files.filter((file) => file.path.endsWith('.py') && !/(^|\/)(migrations|tests?)\//.test(file.path)).map((file) => [file.path, file.content]));
  if (![...sources].some(([, content]) => /\burlpatterns\b/.test(content))) return [];
  for (const [path, content] of sources) sources.set(path, cleaned(content));

  const modulePathOf = (path) => path.replace(/(\/__init__)?\.py$/, '');
  const folderOf = (path) => path.split('/').slice(0, -1).join('/');

  const byModulePath = new Map();
  const byLastName = new Map();
  for (const path of sources.keys()) {
    const modulePath = modulePathOf(path);
    const lastName = modulePath.split('/').pop();
    if (!byModulePath.has(modulePath)) byModulePath.set(modulePath, path);
    if (!byLastName.has(lastName)) byLastName.set(lastName, []);
    byLastName.get(lastName).push(path);
  }

  // `shop.urls`, or `.views` seen from a file -> the file that module is in
  const findModule = (dotted, fromFile) => {
    const dots = dotted.match(/^\.*/)[0].length;
    const wanted = dotted.slice(dots).split('.').filter(Boolean).join('/');
    if (dots) {
      const base = fromFile.split('/').slice(0, -dots).join('/');
      const full = [base, wanted].filter(Boolean).join('/');
      return byModulePath.get(full) || null;
    }
    if (!wanted) return null;
    return (byLastName.get(wanted.split('/').pop()) || [])
      .filter((path) => modulePathOf(path) === wanted || modulePathOf(path).endsWith(`/${wanted}`))
      .sort((a, b) => a.length - b.length)[0] || null;
  };

  // name used in a file -> the module it comes from and the name it has there (none when it is the module itself)
  const importsByFile = new Map();
  const importsOf = (file) => {
    if (importsByFile.has(file)) return importsByFile.get(file);
    const imports = new Map();
    const content = sources.get(file);
    for (const match of content.matchAll(/^[ \t]*from[ \t]+([.\w]+)[ \t]+import[ \t]+(\([^)]*\)|[^\n]+)/gm)) {
      for (const piece of match[2].replace(/[()\\]/g, ' ').split(',')) {
        const [original, alias] = piece.trim().split(/\s+as\s+/);
        if (!original) continue;
        const asModule = findModule(`${match[1]}${match[1].endsWith('.') ? '' : '.'}${original}`, file);
        imports.set(alias || original, asModule ? { file: asModule } : { file: findModule(match[1], file), name: original });
      }
    }
    for (const match of content.matchAll(/^[ \t]*import[ \t]+([\w.]+)(?:[ \t]+as[ \t]+(\w+))?/gm)) {
      imports.set(match[2] || match[1], { file: findModule(match[1], file) });
    }
    importsByFile.set(file, imports);
    return imports;
  };

  // Every class and view function of the project, by name.
  const definitions = new Map();
  for (const [file, content] of sources) {
    for (const match of content.matchAll(/^([ \t]*)(class|(?:async[ \t]+)?def)[ \t]+(\w+)[ \t]*(\()?/gm)) {
      if (match[2] !== 'class' && match[1]) continue;
      if (!definitions.has(match[3])) definitions.set(match[3], []);
      definitions.get(match[3]).push({ file, name: match[3], isClass: match[2] === 'class', index: match.index, indentation: match[1], hasBases: Boolean(match[4]), bodyFrom: match.index + match[0].length });
    }
  }

  // Only the few definitions the routes lead to are read whole.
  const readWhole = (definition) => {
    if (definition.body !== undefined) return definition;
    const content = sources.get(definition.file);
    const bases = definition.hasBases && definition.isClass ? insideBrackets(content, definition.bodyFrom - 1)?.text || '' : '';
    const rest = content.slice(definition.bodyFrom);
    const next = rest.search(new RegExp(`\\n[ \\t]{0,${definition.indentation.length}}[^\\s)\\]}]`));
    return Object.assign(definition, {
      decorators: decoratorsAbove(content, definition.index, definition.indentation),
      bases: splitArguments(bases).map((base) => base.replace(/\[.*$/s, '').split('.').pop().trim()),
      body: next === -1 ? rest : rest.slice(0, next)
    });
  };

  // The definition an expression such as `views.UserList` names in a file; null when it is not in the project.
  const lookUp = (expression, fromFile) => {
    const parts = expression.split('.');
    const name = parts[parts.length - 1];
    const candidates = definitions.get(name) || [];
    if (!candidates.length) return null;
    const source = importsOf(fromFile).get(parts.length > 1 ? parts.slice(0, -1).join('.') : name);
    const home = source?.file || (parts.length === 1 && !source ? fromFile : null);
    const exact = candidates.find((candidate) => candidate.file === home);
    if (exact) return readWhole(exact);
    // A `views` package that gathers what its files define.
    const inside = home && candidates.filter((candidate) => candidate.file.startsWith(`${folderOf(home)}/`));
    if (inside?.length === 1) return readWhole(inside[0]);
    return candidates.length === 1 && source?.file !== null ? readWhole(candidates[0]) : null;
  };

  const lineage = (definition, seen = new Set()) => {
    if (!definition || seen.has(definition)) return { known: [], names: [] };
    seen.add(definition);
    const result = { known: [definition], names: [...definition.bases] };
    for (const base of definition.bases) {
      const parent = lookUp(base, definition.file);
      const above = parent?.isClass ? lineage(parent, seen) : { known: [], names: [] };
      result.known.push(...above.known);
      result.names.push(...above.names);
    }
    return result;
  };

  const attribute = (known, name) => {
    for (const { body } of known) {
      const value = body.match(new RegExp(`^[ \\t]+${name}[ \\t]*(?::[^=\\n]+)?=[ \\t]*(\\[[^\\]]*\\]|\\([^)]*\\)|[^\\n]+)`, 'm'))?.[1];
      if (value) return value;
    }
    return undefined;
  };

  const allowedBy = (known) => {
    const names = attribute(known, 'http_method_names');
    return names ? new Set(stringsIn(names).map((name) => name.toLowerCase())) : null;
  };

  const methodsOfView = (expression, fromFile) => {
    const mapped = expression.match(/\.as_view\(\s*(\{[\s\S]*?\})/)?.[1];
    if (mapped) return [...mapped.matchAll(/(['"])(\w+)\1\s*:/g)].map((match) => match[2].toLowerCase()).filter((method) => HTTP_METHODS.includes(method));

    const className = expression.match(/([\w.]+)\s*\.as_view\b/)?.[1];
    const names = [...expression.matchAll(/[A-Za-z_][\w.]*/g)].map((match) => match[0]);
    const name = className || names[names.length - 1];
    if (!name) return ['get'];
    const definition = lookUp(name, fromFile);
    const shortName = name.split('.').pop();
    if (!definition) return VIEW_METHODS[shortName]?.length ? VIEW_METHODS[shortName] : ['get'];

    if (!definition.isClass) {
      const { decorators } = definition;
      const listed = decorators.match(/@(?:[\w.]+\.)?(?:api_view|require_http_methods)\(\s*([[(][^\])]*[\])])/)?.[1];
      if (listed) return stringsIn(listed).map((method) => method.toLowerCase()).filter((method) => HTTP_METHODS.includes(method));
      if (/@(?:[\w.]+\.)?require_POST\b/.test(decorators)) return ['post'];
      const compared = [...definition.body.matchAll(/\.method\s*==\s*(['"])(\w+)\1/g)].map((match) => match[2].toLowerCase()).filter((method) => HTTP_METHODS.includes(method));
      // A view that only sets one method apart (`if request.method == 'POST'`) also answers GET.
      return compared.length ? [...new Set([...(/@(?:[\w.]+\.)?(require_|api_view)/.test(decorators) ? [] : ['get']), ...compared])] : ['get'];
    }

    const { known, names: baseNames } = lineage(definition);
    const methods = new Set(baseNames.flatMap((base) => VIEW_METHODS[base] || []));
    for (const { body } of known) {
      for (const match of body.matchAll(/^[ \t]+(?:async[ \t]+)?def[ \t]+(get|post|put|patch|delete|head|options)\(/gm)) methods.add(match[1]);
    }
    const allowed = allowedBy(known);
    const found = HTTP_METHODS.filter((method) => methods.has(method) && (!allowed || allowed.has(method)));
    return found.length ? found : ['get'];
  };

  const routes = [];
  const emit = (route) => {
    const path = `/${route.path}`.replace(/\/{2,}/g, '/');
    routes.push({ method: route.method, path, file: route.file, line: route.line, ...(route.name ? { name: route.name } : {}), ...(route.unknown ? { incomplete: true } : {}) });
  };

  const lineOf = (file, index) => lineAt(sources.get(file), index);

  // The routers a file declares: what is registered in each, and the resource it hangs from when it is nested.
  const routersByFile = new Map();
  const routersOf = (file) => {
    if (routersByFile.has(file)) return routersByFile.get(file);
    const content = sources.get(file);
    const routers = new Map();
    for (const match of content.matchAll(/^[ \t]*(\w+)[ \t]*(?::[^=\n]+)?=[ \t]*(?:[\w.]+\.)?(\w*Router)\(/gm)) {
      const args = splitArguments(insideBrackets(content, match.index + match[0].length - 1)?.text || '');
      const router = { file, slash: keyword(args, 'trailing_slash') === 'False' ? '' : '/', registered: [], extendedBy: [], nestedIn: '' };
      if (/^Nested/.test(match[2])) router.nestedIn = `${pythonString(args[1]) || ''}/{${pythonString(keyword(args, 'lookup')) || 'parent'}_pk}/`;
      if (/^Nested/.test(match[2])) router.parent = args[0];
      routers.set(match[1], router);
    }
    for (const [name, router] of routers) {
      for (const match of content.matchAll(new RegExp(`\\b${escapeRegExp(name)}\\.register\\(`, 'g'))) {
        const args = splitArguments(insideBrackets(content, match.index + match[0].length - 1)?.text || '');
        const prefix = pythonString(keyword(args, 'prefix') ?? args[0]);
        const viewset = keyword(args, 'viewset') ?? args[1];
        if (viewset) router.registered.push({ prefix, viewset, index: match.index });
      }
      for (const match of content.matchAll(new RegExp(`\\b${escapeRegExp(name)}\\.registry\\.extend\\(\\s*([\\w.]+)\\.registry`, 'g'))) router.extendedBy.push(match[1]);
    }
    routersByFile.set(file, routers);
    return routers;
  };

  const findRouter = (expression, fromFile) => {
    const parts = expression.split('.');
    const own = parts.length === 1 && routersOf(fromFile).get(expression);
    if (own) return own;
    const source = importsOf(fromFile).get(parts.length > 1 ? parts.slice(0, -1).join('.') : expression);
    return source?.file ? routersOf(source.file).get(source.name || parts[parts.length - 1]) || null : null;
  };

  const emitRouter = (router, context, depth = 0) => {
    if (depth > 5) return;
    const { file, slash } = router;
    const start = `${context.prefix}${router.nestedIn}`;
    for (const { prefix, viewset, index } of router.registered) {
      const definition = lookUp(viewset, file);
      const { known, names } = lineage(definition);
      const actions = new Set(names.flatMap((base) => VIEWSET_ACTIONS[base] || []));
      known.forEach(({ body }) => Object.keys(ACTIONS).forEach((action) => new RegExp(`^[ \\t]+(?:async[ \\t]+)?def[ \\t]+${action}\\(`, 'm').test(body) && actions.add(action)));
      const allowed = allowedBy(known);
      const lookup = stringsIn(attribute(known, 'lookup_url_kwarg'))[0] || stringsIn(attribute(known, 'lookup_field'))[0] || 'pk';
      const base = `${start}${prefix === undefined ? '' : prefix.replace(/\/$/, '')}`;
      const fixedBase = /[\\([]/.test(base) ? fromPattern(base) : base;
      if (fixedBase === null) continue;
      const context2 = { file, line: lineOf(file, index), unknown: context.unknown || prefix === undefined };
      const add = (method, path, extra) => (!allowed || allowed.has(method)) && emit({ method, path, ...context2, ...extra });

      for (const action of Object.keys(ACTIONS).filter((name) => actions.has(name))) {
        const { method, detail } = ACTIONS[action];
        add(method, `${fixedBase}${detail ? `/{${lookup}}` : ''}${slash}`);
      }
      for (const { file: actionFile, body, bodyFrom } of known) {
        const byName = new Map();
        for (const match of body.matchAll(/^[ \t]+@(?:[\w.]+\.)?action\(/gm)) {
          const inside = insideBrackets(body, match.index + match[0].length - 1);
          const name = inside && body.slice(inside.end).match(/^[\s\S]*?\bdef[ \t]+(\w+)/)?.[1];
          if (!name) continue;
          const args = splitArguments(inside.text);
          const urlPath = keyword(args, 'url_path');
          const own = urlPath === undefined ? name : pythonString(urlPath);
          const fixed = own === undefined ? null : /[\\([]/.test(own) ? fromPattern(own) : own;
          if (fixed === null) continue;
          const path = `${fixedBase}${keyword(args, 'detail') === 'True' ? `/{${lookup}}` : ''}/${fixed}${slash}`;
          const where = { file: actionFile, line: lineOf(actionFile, bodyFrom + match.index + match[0].search(/@/)), name };
          const methods = keyword(args, 'methods');
          (methods ? stringsIn(methods).map((method) => method.toLowerCase()) : ['get']).filter((method) => HTTP_METHODS.includes(method)).forEach((method) => add(method, path, where));
          byName.set(name, { path, where });
        }
        for (const match of body.matchAll(/^[ \t]+@(\w+)\.mapping\.(get|post|put|patch|delete)\b/gm)) {
          const action = byName.get(match[1]);
          if (action) add(match[2], action.path, action.where);
        }
      }
    }
    for (const name of router.extendedBy) {
      const other = findRouter(name, file);
      if (other) emitRouter(other, context, depth + 1);
    }
  };

  // What a name is given in a file: the text after every `name =` and `name +=`, with where it starts.
  const valuesOf = (file, name) => {
    const content = sources.get(file);
    return [...content.matchAll(new RegExp(`^[ \\t]*${escapeRegExp(name)}[ \\t]*(?::[^=\\n]+)?\\+?=(?!=)`, 'gm'))].map((match) => {
      const from = match.index + match[0].length;
      let end = from;
      while (end < content.length && content[end] !== '\n') {
        if (/[([{]/.test(content[end])) {
          const bracket = insideBrackets(content, end);
          if (!bracket) {
            // Never closed, as in a file being written: the value ends with its line.
            const newline = content.indexOf('\n', end);
            end = newline === -1 ? content.length : newline;
            break;
          }
          end = bracket.end;
        } else {
          end += 1;
        }
      }
      return { from, end };
    });
  };

  const included = new Set();
  const visiting = [];

  const walkList = (file, name, context) => {
    const key = `${file}#${name}#${context.prefix}`;
    if (visiting.includes(key) || visiting.length > 20) return;
    visiting.push(key);
    const values = valuesOf(file, name);
    // `from shop.web.urls import urlpatterns`: the list is the one of the other file.
    const source = values.length ? null : importsOf(file).get(name);
    if (source?.file && source.name) walkList(source.file, source.name, context);
    for (const { from, end } of values) walkRange(file, from, end, context);
    visiting.pop();
  };

  // `users_urls`, or `users.urls.private_urls`: a list of addresses by its name.
  const walkNamed = (target, file, context) => {
    if (/^\w+$/.test(target)) {
      walkList(file, target, context);
    } else if (/^[\w.]+\.(\w+)$/.test(target)) {
      const parts = target.split('.');
      const module = importsOf(file).get(parts.slice(0, -1).join('.')) || importsOf(file).get(parts.join('.'));
      if (module?.file) walkList(module.file, parts[parts.length - 1] === 'urls' ? 'urlpatterns' : parts[parts.length - 1], context);
    }
  };

  const include = (expression, file, context) => {
    let target = expression.trim();
    if (target.startsWith('(')) target = splitArguments(insideBrackets(target, 0)?.text || '')[0] || '';
    const dotted = pythonString(target);
    if (dotted !== undefined) {
      const module = findModule(dotted, file);
      if (module) {
        included.add(module);
        walkList(module, 'urlpatterns', context);
      }
      return;
    }
    if (target.startsWith('[')) {
      const at = sources.get(file).indexOf(target);
      if (at !== -1) walkRange(file, at, at + target.length, context);
      return;
    }
    const routerName = target.match(/^([\w.]+)\.urls$/)?.[1];
    const router = routerName && findRouter(routerName, file);
    if (router) {
      emitRouter(router, context);
      return;
    }
    const source = importsOf(file).get(target);
    if (source?.file) {
      included.add(source.file);
      walkList(source.file, source.name || 'urlpatterns', context);
    } else {
      walkNamed(target, file, context);
    }
  };

  const walkRange = (file, from, end, context) => {
    const content = sources.get(file);
    const pattern = /\b(path|re_path|url|i18n_patterns)\s*\(|\b([\w.]+)\.urls\b(?!\s*\.)|(?<=[+*]\s*)([A-Za-z_][\w.]*)(?![\w.(])/g;
    pattern.lastIndex = from;
    let match;
    let unclosed = 0;
    while ((match = pattern.exec(content)) && match.index < end) {
      if (match[2]) {
        const router = findRouter(match[2], file);
        if (router) emitRouter(router, context);
        continue;
      }
      if (match[3]) {
        walkNamed(match[3], file, context);
        continue;
      }
      const inside = insideBrackets(content, match.index + match[0].length - 1);
      if (!inside) {
        // One is a file being written. Many are not Python, and each search reads the file to its end.
        if (++unclosed > MAX_UNCLOSED) return;
        continue;
      }
      // The language each address starts with is chosen while running.
      if (match[1] === 'i18n_patterns') {
        walkRange(file, match.index + match[0].length, inside.end - 1, { ...context, unknown: true });
        pattern.lastIndex = inside.end;
        continue;
      }
      pattern.lastIndex = inside.end;
      const args = splitArguments(inside.text);
      const given = pythonString(keyword(args, 'route') ?? args[0]);
      const view = keyword(args, 'view') ?? args[1];
      if (!view) continue;
      const route = given === undefined ? undefined : match[1] === 'path' ? fromPathSyntax(given) : fromPattern(given);
      if (route === null) continue;

      const includes = view.match(/^(?:[\w.]+\.)?include\s*\(/);
      if (includes) {
        const target = splitArguments(insideBrackets(view, includes[0].length - 1)?.text || '')[0];
        if (target) include(target, file, { prefix: `${context.prefix}${route ?? ''}`, unknown: context.unknown || route === undefined });
        continue;
      }
      if (route === undefined || /\.urls$/.test(view)) continue;
      for (const method of methodsOfView(view, file)) {
        emit({ method, path: `${context.prefix}${route}`, file, line: lineOf(file, match.index), unknown: context.unknown });
      }
    }
  };

  const mains = new Set();
  for (const [file, content] of sources) {
    const dotted = content.includes('ROOT_URLCONF') && content.match(/^[ \t]*ROOT_URLCONF[ \t]*=[ \t]*(['"])([\w.]+)\1/m)?.[2];
    const main = dotted && findModule(dotted, file);
    if (main) mains.add(main);
  }
  if (mains.size) {
    mains.forEach((file) => walkList(file, 'urlpatterns', { prefix: '', unknown: false }));
    return routes;
  }

  // Without its settings, a project's start is any list of addresses that no other one includes.
  const lists = [...sources.keys()].filter((file) => /^[ \t]*urlpatterns\b/m.test(sources.get(file)));
  lists.forEach((file) => walkList(file, 'urlpatterns', { prefix: '', unknown: true }));
  routes.length = 0;
  lists.filter((file) => !included.has(file)).forEach((file) => walkList(file, 'urlpatterns', { prefix: '', unknown: true }));
  return routes;
};

export { readDjangoRoutes };
