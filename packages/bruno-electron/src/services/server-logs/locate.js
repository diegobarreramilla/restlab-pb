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

// Source files a log line may point at. The system's default program opens them; anything else is only shown
// in its folder, because the default program of an unknown file may run it.
const SOURCE_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx', '.py', '.rb', '.php', '.java', '.kt', '.scala',
  '.go', '.rs', '.cs', '.fs', '.vb', '.swift', '.ex', '.exs', '.erl', '.clj', '.dart', '.lua', '.pl', '.c', '.cc',
  '.cpp', '.h', '.hpp', '.groovy', '.vue', '.svelte'
]);

// On Windows the default program of these runs them (Windows Script Host, the Python, Ruby and Perl launchers).
const RUN_BY_DEFAULT_ON_WINDOWS = new Set(['.js', '.mjs', '.cjs', '.py', '.rb', '.pl', '.vb']);

/** Whether a located file can be opened with the system's default program without running it. */
const canOpenWithDefaultProgram = (filePath, platform = process.platform) => {
  const extension = path.extname(String(filePath)).toLowerCase();
  if (!SOURCE_EXTENSIONS.has(extension)) return false;
  return !(platform === 'win32' && RUN_BY_DEFAULT_ON_WINDOWS.has(extension));
};

module.exports = { locateInProject, canOpenWithDefaultProgram };
