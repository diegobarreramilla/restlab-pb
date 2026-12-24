/**
 * A repository's own `.git/config` and hooks can name commands that git runs during ordinary reads such as
 * `status` and `diff` (clean filters, textconv) or during commits and checkouts (hooks). A collection that
 * arrives in a zip or a copied folder brings its `.git` with it, so the app does not run git there until the
 * user trusts that repository once. Repositories without such entries need no trust.
 */
const fs = require('fs');
const path = require('path');
const { isRepositoryTrusted, trustRepository } = require('../store/git-trust');

// Keys of the repository's own configuration whose value is a command git may run. `core.fsmonitor` is not
// here because every git call from the app turns it off (see `createSimpleGit`).
const COMMAND_KEYS = [
  /^core\.(hookspath|sshcommand|pager|editor|askpass|gitproxy)$/,
  /^filter\..+\.(clean|smudge|process)$/,
  /^diff\.external$/,
  /^diff\..+\.(textconv|command)$/,
  /^merge\..+\.driver$/,
  /^credential\.(.+\.)?helper$/,
  /^gpg\.(.+\.)?program$/,
  /^sequence\.editor$/,
  /^trailer\..+\.(cmd|command)$/,
  /^remote\..+\.(uploadpack|receivepack)$/
];

const isCommandKey = (name) => COMMAND_KEYS.some((pattern) => pattern.test(name.toLowerCase()));

// Hooks that git would run: any file in the hooks folder except the `.sample` files `git init` writes.
const listHooks = (hooksPath) => {
  try {
    return fs.readdirSync(hooksPath, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.endsWith('.sample'))
      .map((entry) => `hooks/${entry.name}`);
  } catch {
    return [];
  }
};

/** What in the repository's own configuration would run a command. Reading it runs nothing. */
const findRepositoryCommands = async (simpleGit, gitRootPath) => {
  const names = (await simpleGit.raw(['config', '--local', '--includes', '--name-only', '--list']).catch(() => ''))
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const hooksPath = (await simpleGit.raw(['rev-parse', '--git-path', 'hooks']).catch(() => '')).trim();
  return [
    ...new Set(names.filter(isCommandKey)),
    ...(hooksPath ? listHooks(path.resolve(gitRootPath, hooksPath)) : [])
  ];
};

/** The entries that need the user's trust before git runs here, or an empty list. */
const getUntrustedCommands = async (simpleGit, gitRootPath) => {
  if (isRepositoryTrusted(gitRootPath)) {
    return [];
  }
  return findRepositoryCommands(simpleGit, gitRootPath);
};

module.exports = { getUntrustedCommands, findRepositoryCommands, trustRepository };
