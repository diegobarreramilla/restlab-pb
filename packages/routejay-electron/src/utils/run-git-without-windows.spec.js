const fs = require('fs');
const os = require('os');
const path = require('path');
const { runGitWithoutWindows } = require('./run-git-without-windows');

const isRunning = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const waitUntil = async (check) => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((resolve) => setTimeout(resolve, 50));
};

describe('runGitWithoutWindows', () => {
  let dir;
  const originalAskpass = process.env.GIT_ASKPASS;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-git-'));
  });

  afterEach(() => {
    if (originalAskpass === undefined) delete process.env.GIT_ASKPASS;
    else process.env.GIT_ASKPASS = originalAskpass;
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  /** A git alias that runs a Node script, as git runs a credential helper. */
  const runScript = (code, timeoutMs) => {
    const script = path.join(dir, 'script.js');
    fs.writeFileSync(script, code);
    const toShell = (value) => `'${value.replace(/\\/g, '/')}'`;
    return runGitWithoutWindows(['-c', `alias.script=!${toShell(process.execPath)} ${toShell(script)}`, 'script'], { cwd: dir, timeoutMs });
  };

  it('turns off the windows that ask for a user, for that command only', async () => {
    process.env.GIT_ASKPASS = 'ksshaskpass';
    const originalInteractive = process.env.GCM_INTERACTIVE;

    const output = await runScript('console.log(JSON.stringify([process.env.GCM_INTERACTIVE, process.env.GIT_ASKPASS]))', 10000);

    expect(JSON.parse(output)).toEqual(['never', '']);
    expect(process.env.GIT_ASKPASS).toBe('ksshaskpass');
    expect(process.env.GCM_INTERACTIVE).toBe(originalInteractive);
  });

  it('ends the programs git started when the time is up', async () => {
    const pidFile = path.join(dir, 'pid');
    const running = runScript(`require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000);`, 2000);

    await expect(running).rejects.toThrow('did not finish in 2000 ms');

    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    await waitUntil(() => !isRunning(pid));
    expect(isRunning(pid)).toBe(false);
  });

  it('gives the message of git when it fails', async () => {
    await expect(runGitWithoutWindows(['ls-remote', path.join(dir, 'missing')], { cwd: dir, timeoutMs: 10000 })).rejects.toThrow(/missing/);
  });
});
