import { HTTP_METHODS, lineAt, joinPaths, blankComments, insideBrackets, splitArguments, plainString } from './shared';

/**
 * NestJS: `@Get(':id')` and its siblings on the methods of a `@Controller('users')`, after the global
 * prefix, the version and the `RouterModule` path the application gives them.
 */

const VERBS = new Set([...HTTP_METHODS, 'all']);

// `:id(\\d+)?` -> `{id}`; `*`, `*path` and `(.*)` take whatever is left.
const toOpenApiPath = (path) => path
  .replace(/:([A-Za-z_]\w*)(\([^)]*\))?\??/g, '{$1}')
  .replace(/\{?\*\w*\}?|\(\.\*\)/g, '{wildcard}');

const propertyOf = (objectText, name) => {
  for (const piece of splitArguments(objectText)) {
    const match = piece.match(/^['"]?(\w+)['"]?\s*:\s*([\s\S]+)$/);
    if (match?.[1] === name) return match[2].trim();
  }
  return undefined;
};

const objectText = (expression = '') => (expression.startsWith('{') ? insideBrackets(expression, 0)?.text : undefined);

/** Every value of `'a'`, `['a', 'b']` or a constant of the same file; null when one cannot be told. */
const stringsIn = (expression, content) => {
  if (expression.startsWith('[')) {
    const all = splitArguments(insideBrackets(expression, 0)?.text || '').map((piece) => stringsIn(piece, content));
    return all.some((values) => values === null) ? null : all.flat();
  }
  const literal = plainString(expression);
  if (literal !== undefined) return [literal];
  if (/^\w+$/.test(expression)) {
    const constant = content.match(new RegExp(`\\bconst\\s+${expression}\\s*(?::[^=\\n]+)?=\\s*(['"\`][^\\n;]*?)\\s*(?:as\\s+const\\s*)?(?:;|\\n|$)`))?.[1];
    const value = constant && plainString(constant);
    if (value !== undefined) return [value];
  }
  return null;
};

// Decorators written one after another, and what they decorate: `{ decorators, target }`.
const decoratorGroups = (content) => {
  const groups = [];
  const start = /(^|[\s({,])@([A-Z]\w*)/g;
  let match;
  while ((match = start.exec(content))) {
    const decorators = [];
    let at = match.index + match[1].length;
    for (;;) {
      const next = content.slice(at).match(/^\s*@([A-Za-z]\w*(?:\.\w+)*)\s*(\()?/);
      if (!next) break;
      const from = at + next[0].search(/@/);
      let end = at + next[0].length;
      let args = '';
      if (next[2]) {
        const inside = insideBrackets(content, end - 1);
        if (!inside) break;
        args = inside.text;
        end = inside.end;
      }
      decorators.push({ name: next[1], args, index: from });
      at = end;
    }
    if (!decorators.length) continue;
    groups.push({ decorators, target: content.slice(at, at + 300), index: decorators[0].index });
    start.lastIndex = at;
  }
  return groups;
};

// Which application a file belongs to, in a repository that may hold several: everything up to its `src`.
const applicationOf = (filePath) => {
  const folders = filePath.split('/').slice(0, -1);
  const src = folders.lastIndexOf('src');
  return (src === -1 ? folders : folders.slice(0, src + 1)).join('/');
};

const readApplication = (content, application) => {
  const callArguments = (name) => {
    const at = content.search(new RegExp(`\\.${name}\\s*\\(`));
    return at === -1 ? null : splitArguments(insideBrackets(content, content.indexOf('(', at))?.text || '');
  };

  const prefix = callArguments('setGlobalPrefix');
  if (prefix) {
    const values = stringsIn(prefix[0] || '', content);
    application.prefix = values?.[0] || '';
    application.unknown = values === null;
    const excluded = propertyOf(objectText(prefix[1]) || '', 'exclude');
    application.excluded = excluded ? splitArguments(insideBrackets(excluded, 0)?.text || '').map((piece) => plainString(objectText(piece) ? propertyOf(objectText(piece), 'path') : piece)).filter((path) => path !== undefined) : [];
  }

  const versioning = callArguments('enableVersioning');
  if (versioning) {
    const options = objectText(versioning[0]) || '';
    const type = propertyOf(options, 'type');
    if (!type || /\bURI$/.test(type)) {
      const start = propertyOf(options, 'prefix');
      application.versionPrefix = start === 'false' ? '' : (plainString(start) ?? 'v');
      const version = propertyOf(options, 'defaultVersion');
      application.defaultVersions = version ? stringsIn(version, content) || [] : [];
    }
  }
};

// `RouterModule.register([{ path: 'admin', module: AdminModule, children: [...] }])` -> module -> path
const readRouterModules = (listText, prefix, paths) => {
  for (const piece of splitArguments(listText)) {
    const entry = objectText(piece);
    if (entry === undefined) {
      if (/^\w+$/.test(piece)) paths.set(piece, prefix);
      continue;
    }
    const path = joinPaths(prefix, plainString(propertyOf(entry, 'path')) || '');
    const module = propertyOf(entry, 'module');
    if (module) paths.set(module, path);
    const children = propertyOf(entry, 'children');
    if (children?.startsWith('[')) readRouterModules(insideBrackets(children, 0)?.text || '', path, paths);
  }
};

const isExcluded = (path, excluded = []) => excluded.some((pattern) => {
  const wanted = toOpenApiPath(joinPaths(pattern));
  const open = wanted.match(/^(.*?)\/?\{wildcard\}$/);
  return open ? path.startsWith(open[1]) : wanted === path;
});

const readNestRoutes = (files) => {
  const sources = files
    .filter((file) => /\.[mc]?[jt]s$/.test(file.path) && !/\.(d|spec|test|e2e-spec)\.[jt]s$/.test(file.path) && file.content.includes('@nestjs/'))
    .map((file) => ({ path: file.path, content: blankComments(file.content) }));
  if (!sources.length) return [];

  const applications = new Map();
  const modulePaths = new Map();
  const controllerModule = new Map();
  const groupsOf = new Map();

  for (const { path, content } of sources) {
    if (/NestFactory\s*\.\s*create|\.setGlobalPrefix\s*\(|\.enableVersioning\s*\(/.test(content)) {
      const key = applicationOf(path);
      if (!applications.has(key)) applications.set(key, {});
      readApplication(content, applications.get(key));
    }
    for (const match of content.matchAll(/\bRouterModule\s*\.\s*register\s*\(/g)) {
      const list = splitArguments(insideBrackets(content, match.index + match[0].length - 1)?.text || '')[0];
      if (list?.startsWith('[')) readRouterModules(insideBrackets(list, 0)?.text || '', '', modulePaths);
    }
    const groups = decoratorGroups(content);
    groupsOf.set(path, groups);
    for (const { decorators, target } of groups) {
      const module = decorators.find((decorator) => decorator.name === 'Module');
      const className = target.match(/\bclass\s+(\w+)/)?.[1];
      const controllers = module && propertyOf(objectText(module.args.trim()) || '', 'controllers');
      if (!className || !controllers?.startsWith('[')) continue;
      splitArguments(insideBrackets(controllers, 0)?.text || '').forEach((name) => controllerModule.set(name, className));
    }
  }

  const routes = [];
  for (const { path: file, content } of sources) {
    // A library shared by several applications does not say which one serves it.
    const application = applications.get(applicationOf(file)) || (applications.size === 1 ? [...applications.values()][0] : null);
    const settings = application || {};
    let controller = null;

    for (const { decorators, target } of groupsOf.get(file)) {
      const declared = decorators.find((decorator) => decorator.name === 'Controller');
      const versionOf = () => {
        const version = decorators.find((decorator) => decorator.name === 'Version');
        return version ? stringsIn(version.args.trim(), content) || [] : null;
      };
      const className = target.match(/^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+(\w+)/)?.[1];
      if (className) {
        if (!declared) {
          controller = null;
          continue;
        }
        const args = declared.args.trim();
        const options = objectText(args);
        const pathExpression = options === undefined ? args : propertyOf(options, 'path');
        const paths = pathExpression ? stringsIn(pathExpression, content) : [''];
        const ownVersion = options !== undefined ? propertyOf(options, 'version') : undefined;
        controller = {
          paths: paths || [''],
          unknown: paths === null,
          versions: ownVersion ? stringsIn(ownVersion, content) || [] : versionOf(),
          modulePath: modulePaths.get(controllerModule.get(className)) || ''
        };
        continue;
      }
      if (!controller) continue;

      const name = target.match(/^\s*(?:(?:public|protected|private|async|static|override)\s+)*(\w+)\s*[(<=]/)?.[1];
      for (const decorator of decorators) {
        const verb = decorator.name.toLowerCase();
        if (!VERBS.has(verb) || !/^[A-Z][a-z]+$/.test(decorator.name)) continue;
        const args = decorator.args.trim();
        const paths = args ? stringsIn(args, content) : [''];
        // A path that is worked out while running is left out: its start could be told apart, its end could not.
        if (paths === null) continue;

        const versions = versionOf() || controller.versions || settings.defaultVersions || [];
        const versionPaths = settings.versionPrefix !== undefined && versions.length ? versions.map((version) => `${settings.versionPrefix}${version}`) : [''];
        for (const versionPath of versionPaths) {
          for (const controllerPath of controller.paths) {
            for (const path of paths) {
              const own = toOpenApiPath(joinPaths(controller.modulePath, controllerPath, path));
              const isFree = isExcluded(own, settings.excluded);
              const prefix = isFree ? '' : settings.prefix;
              routes.push({
                method: verb === 'all' ? 'get' : verb,
                path: toOpenApiPath(joinPaths(prefix, versionPath, controller.modulePath, controllerPath, path)),
                file,
                line: lineAt(content, decorator.index),
                ...(name ? { name } : {}),
                ...(controller.unknown || (settings.unknown && !isFree) || (!application && applications.size > 1) ? { incomplete: true } : {})
              });
            }
          }
        }
      }
    }
  }
  return routes;
};

export { readNestRoutes };
