/**
 * A repository's own `.git/config` and hooks can name commands that git runs during ordinary reads such as
 * `status` and `diff` (clean filters, textconv) or during commits and checkouts (hooks). A collection that
 * arrives in a zip or a copied folder brings its `.git` with it, so the app does not run git there until the
 * user trusts that repository once. Repositories without such entries need no trust. Its submodules count too:
 * git enters them during `status`, `diff` and `add`, with the configuration each one has.
 */
const fs = require('fs');
const path = require('path');
const { isRepositoryTrusted, trustRepository } = require('../store/git-trust');

// Keys of the repository's own configuration whose value is a command git may run. `core.fsmonitor` is not
// here because every git call from the app turns it off (see `createSimpleGit`).
const COMMAND_KEYS = [
  /^core\.(hookspath|sshcommand|pager|editor|askpass|gitproxy|alternaterefscommand)$/,
  /^hook\..+\.command$/,
  /^filter\..+\.(clean|smudge|process)$/,
  /^diff\.external$/,
  /^diff\..+\.(textconv|command)$/,
  /^merge\..+\.driver$/,
  /^credential\.(.+\.)?helper$/,
  /^gpg\.(.+\.)?program$/,
  /^gpg\.ssh\.defaultkeycommand$/,
  /^sequence\.editor$/,
  /^trailer\..+\.(cmd|command)$/,
  /^remote\..+\.(uploadpack|receivepack|vcs)$/,
  // Lets an address such as `ext::sh -c …` run a command; git refuses those unless the configuration allows them
  /^protocol\.(.+\.)?allow$/
];

const isCommandKey = (name) => COMMAND_KEYS.some((pattern) => pattern.test(name.toLowerCase()));

// The options the app gives git do not reach the git that git itself starts in a submodule
const isSubmoduleCommandKey = (name) => isCommandKey(name) || name.toLowerCase() === 'core.fsmonitor';

const MAX_SUBMODULES = 200;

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

const linesOf = (output) => output.split('\n').map((line) => line.trim()).filter(Boolean);

/** Every key set by the repository itself: its `config` and, with `extensions.worktreeConfig`, `config.worktree`. */
const listOwnKeys = async (runGit, repositoryPath) => {
  const names = linesOf(await runGit(['config', '--local', '--includes', '--name-only', '--list']));
  const worktreeConfig = path.resolve(repositoryPath, (await runGit(['rev-parse', '--git-path', 'config.worktree'])).trim());
  if (!fs.existsSync(worktreeConfig)) return names;
  return [...names, ...linesOf(await runGit(['config', '--file', worktreeConfig, '--includes', '--name-only', '--list']))];
};

// Submodules present on disk, by their path in the repository. Read from the index: `.gitmodules` may leave one out.
const listSubmodules = async (runGit, repositoryPath) => (await runGit(['ls-files', '--stage', '-z']))
  .split('\0')
  .filter((entry) => entry.startsWith('160000 '))
  .map((entry) => entry.slice(entry.indexOf('\t') + 1))
  .filter((submodule) => fs.existsSync(path.join(repositoryPath, submodule, '.git')));

/**
 * What in the configuration of the repository and its submodules would run a command. Reading it runs nothing.
 * `gitIn(folder)` gives the git client for a folder. It throws when the configuration cannot be read, so that
 * such a repository is never taken for a safe one.
 */
const findRepositoryCommands = async (gitIn, gitRootPath) => {
  const found = new Set();
  const pending = [''];
  for (let visited = 0; pending.length; visited++) {
    const submodule = pending.shift();
    if (visited > MAX_SUBMODULES) {
      found.add(submodule);
      break;
    }
    const repositoryPath = path.join(gitRootPath, submodule);
    const runGit = (args) => gitIn(repositoryPath).raw(args);
    const isCommand = submodule ? isSubmoduleCommandKey : isCommandKey;
    const hooksPath = (await runGit(['rev-parse', '--git-path', 'hooks'])).trim();
    const commands = [...(await listOwnKeys(runGit, repositoryPath)).filter(isCommand), ...listHooks(path.resolve(repositoryPath, hooksPath))];
    commands.forEach((command) => found.add(submodule ? `${submodule}: ${command}` : command));
    pending.push(...(await listSubmodules(runGit, repositoryPath)).map((inner) => path.posix.join(submodule, inner)));
  }
  return [...found];
};

/** The entries that need the user's trust before git runs here, or an empty list. */
const getUntrustedCommands = async (gitIn, gitRootPath) => {
  if (isRepositoryTrusted(gitRootPath)) {
    return [];
  }
  return findRepositoryCommands(gitIn, gitRootPath);
};

module.exports = { getUntrustedCommands, findRepositoryCommands, trustRepository };
