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
