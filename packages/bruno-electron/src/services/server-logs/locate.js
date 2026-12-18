const fs = require('fs');
const path = require('path');

/**
 * Finds, inside the user's project folder, the file a log line points at. A server in a container reports
 * its own paths (`/app/src/users.js`), so the longest ending of that path that exists in the project wins.
 * Only paths inside the project are ever answered.
 */
const locateInProject = (projectPath, reportedPath) => {
  if (typeof projectPath !== 'string' || !path.isAbsolute(projectPath)) return null;
  if (typeof reportedPath !== 'string' || !reportedPath || reportedPath.length > 1024) return null;

  let root;
  try {
    root = fs.realpathSync(projectPath);
  } catch (error) {
    return null;
  }
  const isInside = (candidate) => {
    const relative = path.relative(root, candidate);
    return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative);
  };
  const segments = reportedPath.split(/[\\/]+/).filter((segment) => segment && segment !== '.' && segment !== '..');
  for (let start = 0; start < segments.length; start++) {
    const candidate = path.resolve(root, ...segments.slice(start));
    if (!isInside(candidate)) continue;
    try {
      const real = fs.realpathSync(candidate);
      if (isInside(real) && fs.statSync(real).isFile()) return real;
    } catch (error) {
      // Not here; try a shorter ending.
    }
  }
  return null;
};

// Source files that no common runtime registers to run when opened, on any system. The system's default
// program opens them; any other file is only shown in its folder, because its default program may run it
// (Windows Script Host, the Python Launcher on macOS, Lua or Groovy installers).
const INERT_SOURCE_EXTENSIONS = new Set([
  '.ts', '.mts', '.cts', '.tsx', '.java', '.kt', '.go', '.rs', '.cs', '.fs', '.swift', '.dart', '.c', '.cc', '.cpp',
  '.h', '.hpp', '.vue', '.svelte'
]);

// JavaScript runs on open only on Windows; elsewhere its default program is an editor.
const JAVASCRIPT_EXTENSIONS = new Set(['.js', '.mjs', '.cjs']);

/** Whether a located file can be opened with the system's default program without running it. */
const canOpenWithDefaultProgram = (filePath, platform = process.platform) => {
  const extension = path.extname(String(filePath)).toLowerCase();
  if (INERT_SOURCE_EXTENSIONS.has(extension)) return true;
  return platform !== 'win32' && JAVASCRIPT_EXTENSIONS.has(extension);
};

module.exports = { locateInProject, canOpenWithDefaultProgram };
