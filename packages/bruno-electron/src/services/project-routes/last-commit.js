const path = require('path');
const git = require('../../utils/git');
const { getHistory, getLastCommits } = require('../../utils/git-collection');

// How many files one question may ask about: each is a `git log` and a `git status` of its own.
const MAX_FILES = 50;

const isInside = (root, candidate) => {
  const relative = path.relative(root, candidate);
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative);
};

/**
 * The newest commit that touched a file of the linked project, or null. A repository whose configuration
 * would run commands is not read until the user trusts it in the Git tab (`getHistory` refuses it).
 */
const lastCommitOf = async (projectPath, file) => {
  const absolutePath = path.resolve(projectPath, file);
  if (!isInside(projectPath, absolutePath)) return null;
  const gitRootPath = git.getCollectionGitRootPath(projectPath);
  if (!gitRootPath) return null;
  const repositoryPath = path.relative(gitRootPath, absolutePath).split(path.sep).join('/');
  const [commit] = await getHistory(projectPath, { filePath: repositoryPath, limit: 1 });
  return commit || null;
};

/**
 * The newest commit of each of several files of the project, by the file as it was asked for (`src/users.js`):
 * `{ hash, message, author, date, uncommitted }`, where `uncommitted` says the file has changed since, so the
 * commit may not hold what is on disk. A file never committed, outside the project, outside a repository or
 * in a repository not yet trusted gets null; files past the first MAX_FILES distinct ones are not asked about.
 */
const lastCommitsOf = async (projectPath, files) => {
  const wanted = [...new Set((Array.isArray(files) ? files : []).filter((file) => typeof file === 'string' && file))].slice(0, MAX_FILES);
  const empty = Object.fromEntries(wanted.map((file) => [file, null]));
  if (!wanted.length || !git.getCollectionGitRootPath(projectPath)) return empty;

  const inside = wanted.filter((file) => isInside(projectPath, path.resolve(projectPath, file)));
  const found = await getLastCommits(projectPath, inside).catch(() => ({}));
  for (const file of inside) {
    const { commit, uncommitted } = found[file] || {};
    if (commit) empty[file] = { hash: commit.hash, message: commit.message, author: commit.author, date: commit.date, uncommitted };
  }
  return empty;
};

module.exports = { lastCommitOf, lastCommitsOf, MAX_FILES };
