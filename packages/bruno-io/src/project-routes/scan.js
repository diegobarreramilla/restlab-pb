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

const MAX_ENTRIES = 400000;
const MAX_TOTAL_CHARACTERS = 200 * 1024 * 1024;
const MAX_SOURCE_BYTES = 400 * 1024;
const MAX_DESCRIPTION_BYTES = 10 * 1024 * 1024;
// Files and folders opened at the same time.
const BATCH_SIZE = 64;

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

/** Runs `task` over a list, a few at a time, keeping the order of the list. */
const inBatches = async (list, task) => {
  const results = [];
  for (let from = 0; from < list.length; from += BATCH_SIZE) {
    results.push(...await Promise.all(list.slice(from, from + BATCH_SIZE).map(task)));
  }
  return results;
};

const readCandidate = async ({ fullPath, kind }) => {
  try {
    const { size } = await fs.stat(fullPath);
    if (size > (kind === 'description' ? MAX_DESCRIPTION_BYTES : MAX_SOURCE_BYTES)) return null;
    return await fs.readFile(fullPath, 'utf8');
  } catch (error) {
    // A file that cannot be read is left out.
    return null;
  }
};

// The files worth reading, those closest to the root first.
const findCandidates = async (projectPath) => {
  const candidates = [];
  let entriesSeen = 0;
  let level = [projectPath];
  while (level.length) {
    const listings = await inBatches(level, (directory) => fs.readdir(directory, { withFileTypes: true }).catch(() => []));
    const next = [];
    for (const [index, entries] of listings.entries()) {
      for (const entry of entries) {
        if (++entriesSeen > MAX_ENTRIES) return { candidates, truncated: true };
        const fullPath = path.join(level[index], entry.name);
        if (entry.isDirectory()) {
          if (!SKIPPED_DIRECTORIES.has(entry.name)) next.push(fullPath);
          continue;
        }
        const kind = entry.isFile() ? kindOf(entry.name) : null;
        if (kind) candidates.push({ fullPath, kind });
      }
    }
    level = next;
  }
  return { candidates, truncated: false };
};

const scanProject = async (projectPath) => {
  const { candidates, truncated: tooManyEntries } = await findCandidates(projectPath);
  const found = { source: [], manifest: [], description: [], setup: [] };
  // The source code goes last: in a project too big to read whole, it is what can be left half read.
  const inOrder = [...candidates.filter(({ kind }) => kind !== 'source'), ...candidates.filter(({ kind }) => kind === 'source')];
  let charactersRead = 0;
  let next = 0;

  while (next < inOrder.length && charactersRead < MAX_TOTAL_CHARACTERS) {
    const batch = inOrder.slice(next, next + BATCH_SIZE);
    const contents = await Promise.all(batch.map(readCandidate));
    contents.forEach((content, index) => {
      if (content === null) return;
      charactersRead += content.length;
      const { fullPath, kind } = batch[index];
      found[kind].push({ path: path.relative(projectPath, fullPath).split(path.sep).join('/'), content });
    });
    next += batch.length;
  }

  found.setup.push(...await readComposeAbove(projectPath));
  return { sources: found.source, manifests: found.manifest, descriptions: found.description, setup: found.setup, truncated: tooManyEntries || next < inOrder.length };
};

export { scanProject, isRelevantPath, SKIPPED_DIRECTORIES };
