import fs from 'fs/promises';
import path from 'path';
import jsyaml from 'js-yaml';
import { scanProject } from './scan';
import { FRAMEWORKS } from './frameworks';
import { routesToOpenApi } from './to-openapi';
import { readLocalSetup } from './local-setup';

/**
 * Finds the routes of the backend project in a folder, as an OpenAPI document. A description already in
 * the folder is used as it is, because it knows more than the code shows; otherwise the routes are read
 * from the source code of the frameworks in `frameworks.js`. Nothing is run and nothing leaves the machine.
 */

const parseDescription = (content) => {
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    try {
      parsed = jsyaml.load(content);
    } catch (yamlError) {
      return null;
    }
  }
  const isDescription = parsed && typeof parsed === 'object' && (parsed.openapi || parsed.swagger) && parsed.paths && typeof parsed.paths === 'object';
  return isDescription && Object.keys(parsed.paths).length ? parsed : null;
};

// The description with the most paths; among equals, the one closest to the root of the project.
const bestDescription = (files) => {
  const valid = files
    .map((file) => ({ file: file.path, spec: parseDescription(file.content) }))
    // One split into several files names its operations in the others: it says nothing by itself.
    .filter((candidate) => candidate.spec && countOperations(candidate.spec));
  valid.sort((a, b) => Object.keys(b.spec.paths).length - Object.keys(a.spec.paths).length || a.file.split('/').length - b.file.split('/').length || a.file.localeCompare(b.file));
  return valid[0] || null;
};

const countOperations = (spec) =>
  Object.values(spec.paths).reduce((total, pathItem) => total + Object.keys(pathItem || {}).filter((key) => /^(get|post|put|patch|delete|head|options|trace)$/i.test(key)).length, 0);

const readFrameworks = (sources, manifests) => {
  const routes = [];
  const frameworks = [];
  for (const framework of FRAMEWORKS) {
    const found = framework.read([...sources, ...manifests]);
    if (!found.length && !framework.isUsedBy(manifests)) continue;
    routes.push(...found);
    frameworks.push({ id: framework.id, name: framework.name, completeDescription: framework.completeDescription(manifests) });
  }
  return { routes, frameworks };
};

const readProjectRoutes = async (projectPath) => {
  const { sources, manifests, descriptions, setup, truncated } = await scanProject(projectPath);
  const { routes, frameworks } = readFrameworks(sources, manifests);

  const base = { projectPath, frameworks, truncated, localSetup: readLocalSetup({ projectPath, sources, manifests, setup, frameworks }) };
  const existing = bestDescription(descriptions);
  if (existing) {
    return { ...base, source: 'file', specFile: existing.file, spec: existing.spec, routeCount: countOperations(existing.spec), incompleteCount: 0 };
  }
  if (!routes.length) {
    return { ...base, source: 'none', spec: null, routeCount: 0, incompleteCount: 0 };
  }

  const spec = routesToOpenApi(routes, { title: path.basename(projectPath) });
  const operations = Object.values(spec.paths).flatMap((pathItem) => Object.values(pathItem));
  return { ...base, source: 'code', spec, routeCount: operations.length, incompleteCount: operations.filter((operation) => operation['x-routejay-incomplete']).length };
};

const folderOf = (file) => file.path.split('/').slice(0, -1).join('/');

/**
 * What there is to connect in a folder before linking it: the backends it holds, when they are several, and the
 * addresses its files name for each one. A backend is a folder that names its own dependencies and has routes.
 */
const inspectProject = async (projectPath) => {
  const { sources, manifests, setup } = await scanProject(projectPath);
  // The usual port of a framework is a guess, not something the project says.
  const serversOf = (options) => readLocalSetup({ projectPath, frameworks: [], ...options }).servers;

  const folders = [...new Set(manifests.filter((file) => !/^application/.test(file.path.split('/').pop())).map(folderOf))].sort();
  const isPart = new Set(folders);
  const owner = (file) => {
    let folder = folderOf(file);
    while (folder && !isPart.has(folder)) folder = folderOf({ path: folder });
    return isPart.has(folder) ? folder : undefined;
  };
  const byOwner = (files) => {
    const owned = new Map(folders.map((folder) => [folder, []]));
    files.forEach((file) => owned.get(owner(file))?.push(file));
    return owned;
  };
  const sourcesOf = byOwner(sources);
  const manifestsOf = byOwner(manifests);

  const parts = folders.flatMap((folder) => {
    const own = { sources: sourcesOf.get(folder), manifests: manifestsOf.get(folder) };
    const { routes, frameworks } = readFrameworks(own.sources, own.manifests);
    if (!folder || !routes.length) return [];
    const partPath = path.join(projectPath, ...folder.split('/'));
    const ownSetup = setup.filter((file) => /compose/.test(file.path.split('/').pop()) || owner(file) === folder);
    return [{
      projectPath: partPath,
      folder,
      frameworks: frameworks.map(({ name }) => name),
      routeCount: countOperations(routesToOpenApi(routes, { title: folder })),
      servers: serversOf({ ...own, setup: ownSetup, folder: partPath })
    }];
  });

  return { projectPath, servers: serversOf({ sources, manifests, setup }), parts: parts.length > 1 ? parts : [] };
};

/** The routes of a single OpenAPI or Swagger file, in the shape of `readProjectRoutes`; no `spec` when it is not one. */
const readDescriptionFile = async (filePath) => {
  const spec = parseDescription(await fs.readFile(filePath, 'utf8'));
  return { projectPath: path.dirname(filePath), frameworks: [], truncated: false, source: spec ? 'file' : 'none', specFile: path.basename(filePath), spec, routeCount: spec ? countOperations(spec) : 0, incompleteCount: 0 };
};

export { readProjectRoutes, inspectProject, readDescriptionFile, parseDescription };
