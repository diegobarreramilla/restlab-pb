const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { posixifyPath } = require('./filesystem');

const DENY_DIRS = new Set(['node_modules', '.git', '.svn', '.hg', '.bruno']);
// mock-server data, only at the collection root
const MOCKS_DIR = 'mocks';
const DEFAULT_DENYLIST = ['**/.DS_Store', '**/Thumbs.db'];

const sha256 = (input) => crypto.createHash('sha256').update(input).digest('hex');
const idForAbsolutePath = (absolutePath) => sha256(posixifyPath(absolutePath)).slice(0, 21);
const uidForSeed = (seed) => sha256(seed).slice(0, 21);

const resolveDenylist = (patterns) => [...DEFAULT_DENYLIST, ...(patterns || [])];

const GLOB_METACHAR = /[*?[\]{}]/;

// Plain folder names are prefixes, same as the watcher. Globs stay path.matchesGlob
// on the path itself: stripping a trailing slash turns `**/` into `**`.
const matchesPlainPrefix = (relativePathPosix, patterns) => {
  for (const pattern of patterns) {
    const raw = posixifyPath(pattern);
    if (!raw || GLOB_METACHAR.test(raw)) continue;
    const folder = raw.replace(/\/+$/, '');
    if (!folder) continue;
    if (relativePathPosix === folder || relativePathPosix.startsWith(`${folder}/`)) return true;
  }
  return false;
};

const isDenied = (relativePathPosix, patterns) => {
  if (matchesPlainPrefix(relativePathPosix, patterns)) return true;
  for (const pattern of patterns) {
    const raw = posixifyPath(pattern);
    if (!raw || !GLOB_METACHAR.test(raw)) continue;
    if (path.matchesGlob(relativePathPosix, raw)) return true;
  }
  return false;
};

const walk = (root, denylist, { skipUnreadable = false } = {}) => {
  const files = [];
  const directories = [];
  const visited = new Set();
  const visit = (absDir, relDir) => {
    let canonicalDir;
    try {
      canonicalDir = fs.realpathSync(absDir);
    } catch (err) {
      return;
    }
    if (visited.has(canonicalDir)) return;
    visited.add(canonicalDir);

    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch (err) {
      if (skipUnreadable) return;
      throw err;
    }
    if (relDir) directories.push(relDir);

    for (const entry of entries) {
      const childAbs = path.join(absDir, entry.name);
      const childRel = relDir ? path.join(relDir, entry.name) : entry.name;

      let isDir = entry.isDirectory();
      let isFile = entry.isFile();

      if (entry.isSymbolicLink()) {
        try {
          const stat = fs.statSync(childAbs);
          isDir = stat.isDirectory();
          isFile = stat.isFile();
        } catch (err) {
          continue;
        }
      }

      if (isDir) {
        if (DENY_DIRS.has(entry.name)) continue;
        if (!relDir && entry.name === MOCKS_DIR) continue;
        if (matchesPlainPrefix(posixifyPath(childRel), denylist)) continue;
        visit(childAbs, childRel);
      } else if (isFile) {
        if (isDenied(posixifyPath(childRel), denylist)) continue;
        files.push({ relativePath: childRel, absolutePath: childAbs });
      }
    }
  };
  visit(root, '');
  return { files, directories };
};

const COLLECTION_ROOT_BASENAMES = new Set(['collection.bru', 'opencollection.yml']);
const FOLDER_ROOT_BASENAMES = new Set(['folder.bru', 'folder.yml']);
const ROUTEJAY_CONFIG_BASENAME = 'bruno.json';
const ENVIRONMENTS_DIR = 'environments';

const defaultClassify = (relativePath) => {
  const basename = path.basename(relativePath);
  const dirname = path.dirname(relativePath);
  const segments = dirname === '.' || dirname === '' ? [] : dirname.split(path.sep).filter(Boolean);

  if (basename === ROUTEJAY_CONFIG_BASENAME && segments.length === 0) {
    return { format: 'json', type: 'config' };
  }

  const ext = path.extname(basename).slice(1).toLowerCase();
  let format;
  if (ext === 'bru') format = 'bru';
  else if (ext === 'yml' || ext === 'yaml') format = 'yml';
  else return null;

  if (COLLECTION_ROOT_BASENAMES.has(basename) && segments.length === 0) {
    return { format, type: 'collection' };
  }
  if (FOLDER_ROOT_BASENAMES.has(basename)) {
    return { format, type: 'folder' };
  }
  if (segments[0] === ENVIRONMENTS_DIR && segments.length === 1) {
    return { format, type: 'environment' };
  }
  return { format, type: 'request' };
};

module.exports = {
  COLLECTION_ROOT_BASENAMES,
  FOLDER_ROOT_BASENAMES,
  ROUTEJAY_CONFIG_BASENAME,
  ENVIRONMENTS_DIR,
  sha256,
  posixifyPath,
  idForAbsolutePath,
  uidForSeed,
  resolveDenylist,
  isDenied,
  walk,
  defaultClassify
};
