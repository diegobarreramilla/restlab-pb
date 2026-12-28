const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { lastCommitsOf, MAX_FILES } = require('./last-commit');

describe('last commits of route files', () => {
  let dir;
  const run = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });

  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'route-commits-')));
    run('init', '-q');
    run('config', 'user.email', 'test@example.com');
    run('config', 'user.name', 'Test');
    run('config', 'commit.gpgsign', 'false');
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'src', 'users.js'), 'one\n');
    fs.writeFileSync(path.join(dir, 'src', 'orders.js'), 'one\n');
    run('add', '.');
    run('commit', '-q', '-m', 'First');
    fs.writeFileSync(path.join(dir, 'src', 'users.js'), 'two\n');
    run('commit', '-q', '-am', 'Rename the users route');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }));

  it('gives the newest commit of each file asked about, once per file', async () => {
    const commits = await lastCommitsOf(dir, ['src/users.js', 'src/orders.js', 'src/users.js']);
    expect(Object.keys(commits)).toEqual(['src/users.js', 'src/orders.js']);
    expect(commits['src/users.js']).toEqual({ hash: expect.stringMatching(/^[0-9a-f]{40}$/), message: 'Rename the users route', author: 'Test', date: expect.any(String), uncommitted: false });
    expect(commits['src/orders.js'].message).toBe('First');
  });

  it('says when a file has changed since its last commit', async () => {
    fs.writeFileSync(path.join(dir, 'src', 'orders.js'), 'edited\n');
    const commits = await lastCommitsOf(dir, ['src/orders.js', 'src/users.js']);
    expect(commits['src/orders.js']).toMatchObject({ message: 'First', uncommitted: true });
    expect(commits['src/users.js'].uncommitted).toBe(false);
  });

  it('takes a name with brackets as that file, not as a pattern', async () => {
    fs.writeFileSync(path.join(dir, 'src', '[id].js'), 'one\n');
    run('add', '.');
    run('commit', '-q', '-m', 'Add one user');
    fs.writeFileSync(path.join(dir, 'src', 'd.js'), 'one\n');
    run('add', '.');
    run('commit', '-q', '-m', 'Another file');
    fs.writeFileSync(path.join(dir, 'src', 'd.js'), 'edited\n');
    const commits = await lastCommitsOf(dir, ['src/[id].js']);
    expect(commits['src/[id].js']).toMatchObject({ message: 'Add one user', uncommitted: false });
  });

  it('reads names with spaces and accents, and a file renamed since its last commit', async () => {
    fs.writeFileSync(path.join(dir, 'src', 'año nuevo.js'), 'one\n');
    run('add', '.');
    run('commit', '-q', '-m', 'New year');
    run('mv', 'src/users.js', 'src/people.js');
    fs.writeFileSync(path.join(dir, 'src', 'año nuevo.js'), 'two\n');
    const commits = await lastCommitsOf(dir, ['src/año nuevo.js', 'src/users.js', 'src/people.js']);
    expect(commits['src/año nuevo.js']).toMatchObject({ message: 'New year', uncommitted: true });
    expect(commits['src/users.js'].uncommitted).toBe(true);
    expect(commits['src/people.js']).toBe(null);
  });

  it('reads nothing in a repository that runs commands from its own configuration until it is trusted', async () => {
    run('config', 'core.sshCommand', 'echo');
    expect(await lastCommitsOf(dir, ['src/users.js'])).toEqual({ 'src/users.js': null });
  });

  it('gives null for a file outside the project, one never committed, and nothing for what is not a file name', async () => {
    fs.writeFileSync(path.join(dir, 'src', 'new.js'), 'x\n');
    const commits = await lastCommitsOf(dir, ['../elsewhere.js', 'src/new.js', 42, '', null]);
    expect(commits).toEqual({ '../elsewhere.js': null, 'src/new.js': null });
  });

  it('gives nothing outside a repository and asks about at most MAX_FILES files', async () => {
    const plain = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'route-commits-plain-')));
    try {
      expect(await lastCommitsOf(plain, ['a.js'])).toEqual({ 'a.js': null });
    } finally {
      fs.rmSync(plain, { recursive: true, force: true });
    }
    const many = Array.from({ length: MAX_FILES + 5 }, (_, index) => `src/f${index}.js`);
    expect(Object.keys(await lastCommitsOf(dir, many))).toHaveLength(MAX_FILES);
  }, 30000);
});
