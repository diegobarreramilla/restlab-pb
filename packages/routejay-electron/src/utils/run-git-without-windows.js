const { spawn } = require('child_process');

// git asks for a user in a window when it can: Git Credential Manager's on Windows, an askpass program on Linux.
// These turn the windows off and keep the saved credentials working.
const WITHOUT_WINDOWS = { GCM_INTERACTIVE: 'never', GIT_ASKPASS: '' };

/** Ends git and the programs it started, which would outlive it: a credential helper, git-remote-https, ssh. */
const endProcessTree = (child) => {
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => child.kill());
    return;
  }
  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch {
    child.kill('SIGKILL');
  }
};

/**
 * Runs a git command the user did not ask for by name, such as listing branches while an address is typed: it uses
 * the saved credentials and fails when there are none, instead of opening a window to sign in.
 * It does not go through simple-git, which refuses an environment that holds the user's own EDITOR or
 * GIT_SSH_COMMAND, and on a timeout ends git but not the programs git started.
 */
const runGitWithoutWindows = (args, { cwd, timeoutMs }) => new Promise((resolve, reject) => {
  const child = spawn('git', args, {
    cwd,
    env: { ...process.env, ...WITHOUT_WINDOWS },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    // A process group of its own, so that all of it can be ended at once
    detached: process.platform !== 'win32'
  });

  let output = '';
  let errorOutput = '';
  child.stdout.setEncoding('utf8').on('data', (text) => (output += text));
  child.stderr.setEncoding('utf8').on('data', (text) => (errorOutput += text));

  const timer = setTimeout(() => {
    endProcessTree(child);
    reject(new Error(`git ${args[0]} did not finish in ${timeoutMs} ms`));
  }, timeoutMs);

  child.on('error', (error) => {
    clearTimeout(timer);
    reject(error);
  });
  child.on('close', (code) => {
    clearTimeout(timer);
    if (code === 0) resolve(output);
    else reject(new Error(errorOutput.trim() || `git ${args[0]} ended with code ${code}`));
  });
});

module.exports = { runGitWithoutWindows };
