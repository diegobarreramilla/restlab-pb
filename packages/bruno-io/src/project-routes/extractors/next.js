import { HTTP_METHODS, lineAt, joinPaths, blankComments, insideBrackets } from './shared';

/**
 * Next.js, whose routes are its folders: `app/users/[id]/route.ts` exports one function per method, and
 * `pages/api/users/[id].ts` exports one that looks at the method itself.
 */

const APP_ROUTE = /^((?:.*?\/)??)(?:src\/)?app\/((?:.*\/)?)route\.(?:[mc]?[jt]s|[jt]sx)$/;
const PAGES_ROUTE = /^((?:.*?\/)??)(?:src\/)?pages\/(api(?:\/.*)?)\.[mc]?[jt]s$/;
const UPPER = HTTP_METHODS.map((method) => method.toUpperCase());

// Null when the folder is private; more than one path when the last part may be missing (`[[...slug]]`).
const pathsOf = (segments) => {
  const parts = [];
  let optional = false;
  for (const raw of segments) {
    if (/^\(.*\)$/.test(raw) || raw.startsWith('@')) continue;
    if (raw.startsWith('_')) return null;
    if (/^\[\[\.{3}.+\]\]$/.test(raw)) {
      optional = true;
      parts.push('{wildcard}');
    } else if (/^\[\.{3}.+\]$/.test(raw)) parts.push('{wildcard}');
    else parts.push(raw.replace(/\[([^\]]+)\]/g, (match, name) => `{${name.replace(/\W/g, '_')}}`).replace(/%5F/gi, '_'));
  }
  const path = joinPaths(...parts);
  return optional ? [joinPaths(...parts.slice(0, -1)), path] : [path];
};

// The methods a route file exports, with where each one is.
const exportedMethods = (content) => {
  const found = new Map();
  const add = (name, index) => {
    if (UPPER.includes(name) && !found.has(name)) found.set(name, index);
  };
  for (const match of content.matchAll(/\bexport\s+(?:async\s+)?(?:function\s*\*?|const|let|var)\s+(\w+)/g)) add(match[1], match.index);
  for (const match of content.matchAll(/\bexport\s+(?:(?:const|let|var)\s*)?\{([^}]*)\}/g)) {
    for (const piece of match[1].split(',')) add(piece.trim().split(/\s+as\s+|\s*:\s*/).pop(), match.index);
  }
  return found;
};

// The methods a handler asks for: `req.method === 'POST'`, `case 'POST':`, `['GET', 'POST'].includes(req.method)`.
const handledMethods = (content) => {
  const found = new Set();
  const add = (text) => [...text.matchAll(/['"`]([A-Za-z]+)['"`]/g)].forEach(([, name]) => UPPER.includes(name.toUpperCase()) && found.add(name.toUpperCase()));
  for (const match of content.matchAll(/\.method\s*[!=]==?\s*(['"`]\w+['"`])/g)) add(match[1]);
  for (const match of content.matchAll(/(['"`]\w+['"`])\s*[!=]==?\s*\w+\.method\b/g)) add(match[1]);
  for (const match of content.matchAll(/(\[[^\]]*\])\s*\.includes\(\s*\w+\.method\b/g)) add(match[1]);
  for (const match of content.matchAll(/\bswitch\s*\(\s*(?:\w+\.)?method\b[^{]*\{/g)) {
    const body = insideBrackets(content, match.index + match[0].length - 1)?.text || '';
    for (const option of body.matchAll(/\bcase\s+(['"`]\w+['"`])\s*:/g)) add(option[1]);
  }
  if (/['"]next-connect['"]/.test(content)) {
    for (const match of content.matchAll(new RegExp(`\\.(${HTTP_METHODS.join('|')})\\s*\\(`, 'g'))) found.add(match[1].toUpperCase());
  }
  return found.size ? [...found] : ['GET'];
};

const readNextRoutes = (files) => {
  const usesNext = (folder) => files.some((file) => {
    const name = file.path.slice(folder.length);
    if (!file.path.startsWith(folder) || name.includes('/')) return false;
    return /^next\.config\.[mc]?[jt]s$/.test(name) || (name === 'package.json' && /"next"\s*:/.test(file.content));
  });
  const known = new Map();
  // The application a folder belongs to, or null when it is not a Next.js one; its own start may not be readable.
  const applicationIn = (folder) => {
    if (known.has(folder)) return known.get(folder);
    let application = null;
    if (usesNext(folder)) {
      const config = files.find((file) => file.path.startsWith(folder) && /^next\.config\.[mc]?[jt]s$/.test(file.path.slice(folder.length)));
      const base = config && blankComments(config.content).match(/\bbasePath\s*:\s*(?:(['"`])([^'"`\n$]*)\1|(\S))/);
      application = { basePath: base?.[2] || '', unknown: Boolean(base?.[3]) };
    }
    known.set(folder, application);
    return application;
  };

  const routes = [];
  for (const file of files) {
    const inApp = file.path.match(APP_ROUTE);
    const inPages = inApp ? null : file.path.match(PAGES_ROUTE);
    if (!inApp && !inPages) continue;
    const application = applicationIn((inApp || inPages)[1]);
    if (!application) continue;

    const content = blankComments(file.content);
    const segments = (inApp || inPages)[2].split('/').filter(Boolean);
    let methods;
    if (inApp) {
      methods = [...exportedMethods(content)];
    } else {
      const at = content.search(/\bexport\s+default\b|\bexport\s*\{[^}]*\bdefault\b|\bmodule\.exports\s*=/);
      if (at === -1 || /\.(test|spec)$/.test(segments[segments.length - 1])) continue;
      if (segments[segments.length - 1] === 'index') segments.pop();
      methods = handledMethods(content).map((method) => [method, at]);
    }

    for (const path of pathsOf(segments) || []) {
      for (const [method, index] of methods) {
        routes.push({
          method: method.toLowerCase(),
          path: joinPaths(application.basePath, path),
          file: file.path,
          line: lineAt(content, index),
          ...(application.unknown ? { incomplete: true } : {})
        });
      }
    }
  }
  return routes;
};

export { readNextRoutes };
