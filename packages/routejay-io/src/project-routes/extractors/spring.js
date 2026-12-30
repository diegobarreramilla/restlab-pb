import { lineAt, joinPaths, withoutComments } from './shared';

/**
 * Spring (Java and Kotlin): `@GetMapping("/x")` and the other mapping annotations on the methods of a
 * controller, under the `@RequestMapping` of its class and the context path of the application.
 */

const MAPPINGS = { GetMapping: 'get', PostMapping: 'post', PutMapping: 'put', PatchMapping: 'patch', DeleteMapping: 'delete' };

// The text between the `(` at `open` and its matching `)`; empty when the annotation has no arguments.
const annotationArguments = (content, end) => {
  if (content[end] !== '(') return { args: '', length: 0 };
  let depth = 0;
  for (let i = end; i < content.length && i < end + 2000; i++) {
    if (content[i] === '(') depth++;
    else if (content[i] === ')' && --depth === 0) return { args: content.slice(end + 1, i), length: i - end + 1 };
  }
  return { args: '', length: 0 };
};

// `"/a"`, `value = "/a"`, `path = {"/a", "/b"}`: every path the annotation names, or one empty path.
const pathsIn = (args) => {
  const named = args.match(/\b(?:value|path)\s*=\s*(\{[^}]*\}|\[[^\]]*\]|"[^"]*")/)?.[1];
  const source = named ?? (/^\s*(\{|\[|")/.test(args) ? args.split(/,\s*\w+\s*=/)[0] : '');
  const paths = [...source.matchAll(/"([^"]*)"/g)].map((match) => match[1]);
  return paths.length ? paths : [''];
};

// `method = RequestMethod.POST`, `method = POST` (static import) or `method = {GET, POST}`.
const requestMethodsIn = (args) => {
  const named = args.match(/\bmethod\s*=\s*(\{[^}]*\}|\[[^\]]*\]|[\w.]+)/)?.[1] || '';
  return [...named.matchAll(/\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/g)].map((match) => match[1].toLowerCase());
};

const toOpenApiPath = (path) => path.replace(/\{(\w+):[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '{$1}');

const contextPathOf = (files) => {
  for (const file of files) {
    if (!/(^|\/)application[^/]*\.(properties|ya?ml)$/.test(file.path)) continue;
    const found = file.content.match(/server\.servlet\.context-path\s*[=:]\s*(\S+)/) || file.content.match(/^\s*context-path\s*:\s*(\S+)/m);
    if (found) return found[1].replace(/^['"]|['"]$/g, '');
  }
  return '';
};

const readSpringRoutes = (files) => {
  const contextPath = contextPathOf(files);
  const routes = [];

  for (const file of files) {
    if (!/\.(java|kt)$/.test(file.path) || !/@(Rest)?Controller\b/.test(file.content)) continue;
    const content = withoutComments(file.content);
    if (!/@(Rest)?Controller\b/.test(content)) continue;

    const classes = [...content.matchAll(/\b(?:class|interface)\s+\w+/g)].map((match) => match.index);
    const annotations = [];
    for (const match of content.matchAll(/@(RequestMapping|GetMapping|PostMapping|PutMapping|PatchMapping|DeleteMapping)\b\s*/g)) {
      const end = match.index + match[0].length;
      const { args, length } = annotationArguments(content, end);
      annotations.push({ kind: match[1], args, index: match.index, end: end + length });
    }

    // A `@RequestMapping` belongs to a class when nothing but annotations and modifiers stand between them.
    const classPrefixes = new Map();
    for (const annotation of annotations) {
      if (annotation.kind !== 'RequestMapping') continue;
      const nextClass = classes.find((index) => index > annotation.end);
      if (nextClass === undefined) continue;
      const between = content.slice(annotation.end, nextClass).replace(/@\w+(\s*\((?:[^()]|\([^()]*\))*\))?/g, '');
      if (/^[\s\w]*$/.test(between)) {
        classPrefixes.set(nextClass, pathsIn(annotation.args)[0]);
        annotation.isClassLevel = true;
      }
    }

    for (const annotation of annotations) {
      if (annotation.isClassLevel) continue;
      const owner = [...classes].reverse().find((index) => index < annotation.index);
      if (owner === undefined) continue;

      const methods = annotation.kind === 'RequestMapping'
        ? requestMethodsIn(annotation.args)
        : [MAPPINGS[annotation.kind]];
      const name = content.slice(annotation.end, annotation.end + 600).match(/(?:\bfun\s+|\s)(\w+)\s*\(/)?.[1];

      for (const path of pathsIn(annotation.args)) {
        for (const method of methods.length ? methods : ['get']) {
          routes.push({
            method,
            path: toOpenApiPath(joinPaths(contextPath, classPrefixes.get(owner) || '', path)),
            file: file.path,
            line: lineAt(content, annotation.index),
            ...(name ? { name } : {})
          });
        }
      }
    }
  }
  return routes;
};

export { readSpringRoutes };
