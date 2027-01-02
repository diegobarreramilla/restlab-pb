const { execFile } = require('child_process');
const { waitForShellEnv } = require('../../store/shell-env-state');

const LOCAL_TIMEOUT_MS = 5000;
const MAX_BUFFER = 8 * 1024 * 1024;

/**
 * Runs a command the user already has. Nothing goes through a shell.
 * An app opened from the macOS Finder starts without the PATH of the user's shell, where these commands live.
 */
const runTool = async (command, args, { timeout = LOCAL_TIMEOUT_MS } = {}) => {
  await waitForShellEnv();
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout, maxBuffer: MAX_BUFFER, windowsHide: true }, (error, stdout, stderr) => {
      // Past the buffer the output is cut; what arrived is still the start of the window.
      if (error && error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
        resolve({ stdout, stderr, truncated: true });
        return;
      }
      if (error) {
        error.stderr = stderr;
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
};

const RFC3339_LINE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2}) ?(.*)$/;

/** Splits "2026-12-17T10:00:00.123456789Z text" into its time in milliseconds and its text; null
 * without a time. `exact` keeps the part of a millisecond that tells which of two close lines came first. */
const splitTimestamp = (raw) => {
  const match = RFC3339_LINE.exec(raw);
  if (!match) return null;
  const [, seconds, fraction = '', zone, text] = match;
  const time = Date.parse(`${seconds}.${(fraction + '000').slice(0, 3)}${zone}`);
  if (Number.isNaN(time)) return { time: null, exact: null, text };
  return { time, exact: time + Number(`0.${fraction.slice(3) || 0}`), text };
};

module.exports = { runTool, splitTimestamp, LOCAL_TIMEOUT_MS };
