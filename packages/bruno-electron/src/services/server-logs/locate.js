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

module.exports = { locateInProject };
