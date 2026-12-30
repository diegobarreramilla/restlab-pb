import path from 'path';
import jsyaml from 'js-yaml';

/**
 * Where a project listens when a developer starts it on their machine, and the variables it shares as an example.
 * Everything comes from files of the project: no port is tried and no server is asked.
 */

// Where each framework listens when the project says nothing.
const USUAL_PORTS = { fastapi: 8000, spring: 8080, flask: 5000, nextjs: 3000, django: 8000, laravel: 8000, rails: 3000 };

const LOCAL_SPRING_PROFILE = /^application(-(local|dev|development))?\.(properties|ya?ml)$/;

const nameOf = (file) => file.path.split('/').pop();
const lineAt = (content, index) => content.slice(0, index).split('\n').length;
const isPort = (port) => Number.isInteger(port) && port > 0 && port < 65536;

// `8080`, `"8080"` or a variable with a default: `${PORT:8080}` (Spring), `${PORT:-8080}` (Compose).
const portIn = (value) => {
  const text = String(value ?? '').trim().replace(/^(['"])(.*)\1$/, '$2');
  const port = Number(text.match(/^\$\{[^:{}]+:-?(\d+)\}$/)?.[1] ?? (/^\d+$/.test(text) ? text : NaN));
  return isPort(port) ? port : null;
};

const serverAt = (port, file, index) => (port ? [{ url: `http://localhost:${port}`, location: index === undefined ? file.path : `${file.path}:${lineAt(file.content, index)}` }] : []);

const matchesOf = (file, pattern) =>
  [...file.content.matchAll(pattern)].flatMap((match) => serverAt(portIn(match[1]), file, match.index + match[0].length - 1));

const readLaunchSettings = (file) => {
  const servers = [];
  for (const match of file.content.matchAll(/"applicationUrl"\s*:\s*"([^"]+)"/g)) {
    // The plain address goes first: the certificate of the other one is the developer's own, and is refused by default.
    const urls = match[1].split(';').filter((url) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(url));
    urls.sort((a, b) => a.startsWith('https') - b.startsWith('https'));
    urls.forEach((url) => servers.push({ url: url.replace(/\/$/, ''), location: `${file.path}:${lineAt(file.content, match.index)}` }));
  }
  return servers;
};

const loadYaml = (content) => {
  try {
    return jsyaml.loadAll(content).filter((document) => document && typeof document === 'object');
  } catch (error) {
    return [];
  }
};

const readSpringPort = (file) => {
  if (file.path.endsWith('.properties')) return matchesOf(file, /^[ \t]*server\.port[ \t]*[=:][ \t]*(\S+)/gm);
  const [document] = loadYaml(file.content).filter((each) => each.server?.port ?? each['server.port']);
  return document ? serverAt(portIn(document.server?.port ?? document['server.port']), file) : [];
};

// `3000:80`, `127.0.0.1:3000:80` or `{ published: 3000 }`; `80` alone gets a different port each time.
const publishedPort = (entry) => {
  if (entry && typeof entry === 'object') return portIn(entry.published);
  const withoutTarget = String(entry).match(/^(.+):\d+(?:\/tcp)?$/)?.[1];
  return withoutTarget ? portIn(withoutTarget.replace(/^(\d+\.){3}\d+:/, '')) : null;
};

// The folder a service is built from: the one of its Dockerfile when the whole repository is the context.
const buildFolder = (build, composeFolder) => {
  const { context = '.', dockerfile = 'Dockerfile' } = typeof build === 'string' ? { context: build } : build;
  return path.dirname(path.resolve(composeFolder, String(context), String(dockerfile)));
};

const isInside = (folder, parent) => {
  const relative = path.relative(parent, folder);
  return relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative);
};

// Only what is built from the folder: the images it downloads are its database, its cache…
const readCompose = (folder, projectPath) => (file) =>
  loadYaml(file.content)
    .flatMap(({ services }) => Object.values(services && typeof services === 'object' ? services : {}))
    .filter((service) => service?.build && Array.isArray(service.ports))
    .filter(({ build }) => isInside(buildFolder(build, path.resolve(projectPath, path.dirname(file.path))), folder))
    .flatMap((service) => service.ports.flatMap((entry) => serverAt(publishedPort(entry), file)));

const readScripts = (file) => {
  let scripts;
  try {
    ({ scripts } = JSON.parse(file.content));
  } catch (error) {
    return [];
  }
  return ['dev', 'start:dev', 'start', 'serve'].flatMap((name) => {
    const command = scripts?.[name];
    const port = typeof command === 'string' && command.match(/(?:\bPORT=|--port[= ]|\s-p[= ]?)(\d+)\b/)?.[1];
    return port ? serverAt(portIn(port), file) : [];
  });
};

const LISTENS = /(?:\.listen\(\s*|\.ListenAndServe\(\s*["'`]:|\.Run\(\s*["'`]:|\.Start\(\s*["'`]:|\bPORT\b['"]?\]?\s*(?:\|\||\?\?)\s*['"]?)(\d{2,5})\b/g;
const TEST_FILE = /(^|\/)(tests?|__tests__|e2e|spec)\/|[._-](test|spec)\.\w+$/;

const readExampleVariables = (file) =>
  file.content.split(/\r\n|\r|\n/).flatMap((line, index) => {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*)$/);
    if (!match) return [];
    const quoted = match[2].match(/^(['"])(.*?)\1/);
    return [{ name: match[1], value: quoted ? quoted[2] : match[2].replace(/(^|\s)#.*$/, '').trim(), location: `${file.path}:${index + 1}` }];
  });

const depthOf = (file) => file.path.split('/').length;

/**
 * `servers`, the addresses found with the most reliable first, and `variables`, the ones of its `.env.example`.
 * With `folder`, the files are still those of the whole project, and only what is started from that folder counts.
 */
const readLocalSetup = ({ projectPath, folder = projectPath, sources, manifests, setup, frameworks }) => {
  const closestFirst = (files) => [...files].sort((a, b) => depthOf(a) - depthOf(b) || a.path.localeCompare(b.path));
  const from = (files, isIt, read) => closestFirst(files).filter((file) => isIt.test(nameOf(file))).flatMap(read);

  const variables = from(setup, /^\.env\./, readExampleVariables);
  const servers = [
    ...from(setup, /^launchSettings\.json$/, readLaunchSettings),
    ...from(manifests, LOCAL_SPRING_PROFILE, readSpringPort),
    ...variables.filter(({ name }) => /^(APP_|SERVER_|HTTP_)?PORT$/.test(name)).flatMap(({ value, location }) => (portIn(value) ? [{ url: `http://localhost:${portIn(value)}`, location }] : [])),
    ...from(manifests, /^package\.json$/, readScripts),
    ...closestFirst(sources).filter((file) => !TEST_FILE.test(file.path)).flatMap((file) => matchesOf(file, LISTENS)),
    ...from(setup, /compose/, readCompose(folder, projectPath)),
    ...frameworks.filter(({ id }) => USUAL_PORTS[id]).map(({ id, name }) => ({ url: `http://localhost:${USUAL_PORTS[id]}`, framework: name }))
  ];

  const seen = new Set();
  return { variables, servers: servers.filter(({ url }) => !seen.has(url) && seen.add(url)) };
};

export { readLocalSetup };
