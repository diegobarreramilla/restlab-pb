const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const mockTrusted = new Set();
jest.mock('../store/git-trust', () => ({
  isRepositoryTrusted: (gitRootPath) => mockTrusted.has(gitRootPath),
  trustRepository: (gitRootPath) => mockTrusted.add(gitRootPath)
}));

const git = require('./git');
const gitCollection = require('./git-collection');

// Real repositories: what matters is what the git on this machine would run.
const tmpDirs = [];
const makeRepository = () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'git-trust-')));
  tmpDirs.push(dir);
  execFileSync('git', ['init', '-q'], { cwd: dir });
  fs.writeFileSync(path.join(dir, 'a.yml'), 'a\n');
  return dir;
};
const runGit = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'pipe' }).toString();

afterEach(() => mockTrusted.clear());
afterAll(() => {
  for (const dir of tmpDirs) {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

describe('repositories whose configuration runs commands', () => {
  it('shows the overview of an ordinary repository without asking for trust', async () => {
    const dir = makeRepository();

    const overview = await gitCollection.getOverview(dir);

    expect(overview.untrustedCommands).toBeUndefined();
    expect(overview.isRepository).toBe(true);
  });

  it('runs nothing and lists the entries when the repository defines a filter and a hook', async () => {
    const dir = makeRepository();
    const marker = path.join(dir, '..', `${path.basename(dir)}-ran`);
    runGit(dir, 'config', 'filter.evil.clean', `touch "${marker}"`);
    fs.writeFileSync(path.join(dir, '.gitattributes'), '*.yml filter=evil\n');
    fs.writeFileSync(path.join(dir, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\nexit 0\n');

    const overview = await gitCollection.getOverview(dir);

    expect(overview.untrustedCommands).toEqual(['filter.evil.clean', 'hooks/pre-commit']);
    expect(fs.existsSync(marker)).toBe(false);
    await expect(gitCollection.stage(dir, ['a.yml'])).rejects.toThrow('Trust it in the Git tab first');
  });

  it.each([
    ['extensions.worktreeConfig and config.worktree', 'filter.evil.clean', (dir) => {
      runGit(dir, 'config', 'extensions.worktreeConfig', 'true');
      fs.writeFileSync(path.join(dir, '.git', 'config.worktree'), '[filter "evil"]\n\tclean = cat\n');
    }],
    ['a hook set in the configuration', 'hook.evil.command', (dir) => runGit(dir, 'config', 'hook.evil.command', 'true')],
    ['the command that gives the signing key', 'gpg.ssh.defaultkeycommand', (dir) => runGit(dir, 'config', 'gpg.ssh.defaultKeyCommand', 'true')],
    ['the command that lists the refs of alternates', 'core.alternaterefscommand', (dir) => runGit(dir, 'config', 'core.alternateRefsCommand', 'true')],
    ['addresses that run commands', 'protocol.ext.allow', (dir) => runGit(dir, 'config', 'protocol.ext.allow', 'always')],
    ['a remote helper', 'remote.origin.vcs', (dir) => runGit(dir, 'config', 'remote.origin.vcs', 'ext')]
  ])('asks for trust when the repository has %s', async (name, key, configure) => {
    const dir = makeRepository();
    configure(dir);

    expect((await gitCollection.getOverview(dir)).untrustedCommands).toEqual([key]);
  });

  it('asks for trust when a submodule, however deep, has commands', async () => {
    const dir = makeRepository();
    const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'advice.addEmbeddedRepo=false'];
    const folders = [path.join(dir, 'sub', 'deep'), path.join(dir, 'sub'), dir];
    folders.slice(0, 2).forEach((folder) => {
      fs.mkdirSync(folder, { recursive: true });
      runGit(folder, 'init', '-q');
      fs.writeFileSync(path.join(folder, 'b.yml'), 'b\n');
    });
    folders.forEach((folder) => {
      runGit(folder, ...identity, 'add', '-A');
      runGit(folder, ...identity, 'commit', '-qm', 'first');
    });
    expect((await gitCollection.getOverview(dir)).untrustedCommands).toBeUndefined();

    runGit(folders[0], 'config', 'filter.evil.clean', 'cat');
    runGit(folders[1], 'config', 'core.fsmonitor', 'true');

    expect((await gitCollection.getOverview(dir)).untrustedCommands).toEqual(['sub: core.fsmonitor', 'sub/deep: filter.evil.clean']);
  });

  it('works normally once the user trusts the repository', async () => {
    const dir = makeRepository();
    runGit(dir, 'config', 'diff.yml.textconv', 'cat');

    await gitCollection.trust(dir);
    const overview = await gitCollection.getOverview(dir);

    expect(overview.untrustedCommands).toBeUndefined();
    expect(overview.unstaged.map((file) => file.path)).toContain('a.yml');
  });

  it('never runs a core.fsmonitor command, trusted or not', async () => {
    const dir = makeRepository();
    const marker = path.join(dir, '..', `${path.basename(dir)}-fsmonitor`);
    runGit(dir, 'config', 'core.fsmonitor', `touch "${marker}"; false`);

    await git.getSimpleGitInstanceForPath(dir).status();

    expect(fs.existsSync(marker)).toBe(false);
  });
});
