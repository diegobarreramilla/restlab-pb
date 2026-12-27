import fs from 'fs/promises';
import path from 'path';

/**
 * Reads the files of a project that can say something about its routes: source code of the supported
 * languages, the files that name its dependencies, anything that looks like an OpenAPI description, and the
 * files that say how it is started. A real `.env` is never opened, only the example a project shares.
 * Dependencies, build output and version control are skipped, and the amount read is capped so that
 * pointing at a huge folder by mistake stays harmless.
 */

const SKIPPED_DIRECTORIES = new Set([
  'node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', 'target', 'bin', 'obj', 'venv', '.venv', 'env',
  '__pycache__', '.next', '.nuxt', 'coverage', 'vendor', '.idea', '.vscode', '.gradle', '.mvn', 'site-packages', '.tox', '.cache'
]);
const SOURCE_EXTENSIONS = new Set(['.js', '.ts', '.mjs', '.cjs', '.py', '.java', '.kt', '.cs', '.go', '.php', '.rb']);
const MANIFESTS = /^(package\.json|requirements[\w.-]*\.txt|pyproject\.toml|Pipfile|setup\.py|pom\.xml|build\.gradle(\.kts)?|[^/]+\.csproj|go\.mod|composer\.json|Gemfile|application[\w.-]*\.(properties|ya?ml))$/;
const SETUP = /^((docker-)?compose[\w.-]*\.ya?ml|launchSettings\.json|\.env\.(example|sample|template|dist))$/;
const DESCRIPTION_NAME = /(openapi|swagger|api-docs)[^/]*\.(json|ya?ml)$/i;

const COMPOSE = /^(docker-)?compose[\w.-]*\.ya?ml$/;

const MAX_ENTRIES = 60000;
const MAX_FILES = 6000;
const MAX_SOURCE_BYTES = 400 * 1024;
const MAX_DESCRIPTION_BYTES = 10 * 1024 * 1024;

const kindOf = (name) => {
  if (DESCRIPTION_NAME.test(name)) return 'description';
  if (MANIFESTS.test(name)) return 'manifest';
  if (SETUP.test(name)) return 'setup';
  if (name.endsWith('.d.ts') || /\.min\.js$/.test(name)) return null;
  // The other `.tsx` files of a Next.js project are its pages.
  return SOURCE_EXTENSIONS.has(path.extname(name)) || /^route\.[jt]sx$/.test(name) ? 'source' : null;
};

/** Whether a change to this path can change what is read from the project it is in. */
const isRelevantPath = (filePath) => {
  const parts = filePath.split(/[\\/]/);
  return !parts.some((part) => SKIPPED_DIRECTORIES.has(part)) && kindOf(parts[parts.length - 1]) !== null;
};

// A service of a repository with several is often started by the Compose file at its root, above the folder chosen.
// Only that kind of file is read there, and only up to the root of the repository.
const readComposeAbove = async (projectPath) => {
  const found = [];
  let directory = projectPath;
  while (true) {
    const entries = await fs.readdir(directory).catch(() => []);
    if (directory !== projectPath) {
      for (const name of entries.filter((entry) => COMPOSE.test(entry))) {
        const fullPath = path.join(directory, name);
        const stats = await fs.stat(fullPath).catch(() => null);
        if (!stats?.isFile() || stats.size > MAX_SOURCE_BYTES) continue;
        const content = await fs.readFile(fullPath, 'utf8').catch(() => null);
        if (content !== null) found.push({ path: path.relative(projectPath, fullPath).split(path.sep).join('/'), content });
      }
    }
    if (entries.includes('.git')) return found;
    const parent = path.dirname(directory);
    if (parent === directory) return [];
    directory = parent;
  }
};

const scanProject = async (projectPath) => {
  const sources = [];
  const manifests = [];
  const descriptions = [];
  const setup = [];
  let entriesSeen = 0;
  let filesRead = 0;
  let truncated = false;

  const pending = [projectPath];
  while (pending.length) {
    const directory = pending.shift();
    let entries;
    try {
      entries = await fs.readdir(directory, { withFileTypes: true });
    } catch (error) {
      continue;
    }

    for (const entry of entries) {
      if (++entriesSeen > MAX_ENTRIES || filesRead >= MAX_FILES) {
        truncated = true;
        pending.length = 0;
        break;
      }
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.has(entry.name)) pending.push(fullPath);
        continue;
      }
      const kind = entry.isFile() ? kindOf(entry.name) : null;
      if (!kind) continue;

      try {
        const { size } = await fs.stat(fullPath);
        if (size > (kind === 'description' ? MAX_DESCRIPTION_BYTES : MAX_SOURCE_BYTES)) continue;
        const file = { path: path.relative(projectPath, fullPath).split(path.sep).join('/'), content: await fs.readFile(fullPath, 'utf8') };
        filesRead++;
        if (kind === 'description') descriptions.push(file);
        else if (kind === 'manifest') manifests.push(file);
        else if (kind === 'setup') setup.push(file);
        else sources.push(file);
      } catch (error) {
        // A file that cannot be read is left out.
      }
    }
  }

  setup.push(...await readComposeAbove(projectPath));
  return { sources, manifests, descriptions, setup, truncated };
};

export { scanProject, isRelevantPath, SKIPPED_DIRECTORIES };
