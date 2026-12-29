const { execFile } = require('child_process');
const { CONTAINER_NAME } = require('./sources');
const { waitForShellEnv } = require('../../store/shell-env-state');

const DOCKER_TIMEOUT_MS = 5000;
const DOCKER_MAX_BUFFER = 8 * 1024 * 1024;

// An app opened from the macOS Finder starts without the PATH of the user's shell, where `docker` lives.
const runDocker = async (args) => {
  await waitForShellEnv();
  return execDocker(args);
};

const execDocker = (args) => new Promise((resolve, reject) => {
  execFile('docker', args, { timeout: DOCKER_TIMEOUT_MS, maxBuffer: DOCKER_MAX_BUFFER, windowsHide: true }, (error, stdout, stderr) => {
    // Past the buffer docker's output is cut; what arrived is still the start of the window.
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

const toDockerTime = (ms) => (ms / 1000).toFixed(3);

// `docker logs --timestamps` prefixes every line with an RFC 3339 time with nanoseconds.
const TIMESTAMPED_LINE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2}) ?(.*)$/;

// A line without a timestamp takes the time of the line before it, so sorting keeps it where it was written.
const parseDockerLines = (output, stream) => {
  const lines = [];
  let previousTime = null;
  for (const raw of output.split(/\r\n|\r|\n/)) {
    if (!raw) continue;
    const match = TIMESTAMPED_LINE.exec(raw);
    if (!match) {
      lines.push({ time: previousTime, stream, text: raw });
      continue;
    }
    const [, seconds, fraction = '', zone, text] = match;
    const time = Date.parse(`${seconds}.${(fraction + '000').slice(0, 3)}${zone}`);
    previousTime = Number.isNaN(time) ? previousTime : time;
    lines.push({ time: previousTime, stream, text });
  }
  return lines;
};

const describeDockerError = (error) => {
  if (error.code === 'ENOENT') return 'docker-not-found';
  if (error.killed) return 'docker-timeout';
  const stderr = String(error.stderr || '');
  if (/no such container/i.test(stderr)) return 'container-not-found';
  if (/cannot connect to the docker daemon|is the docker daemon running|error during connect/i.test(stderr)) return 'docker-not-running';
  if (/permission denied/i.test(stderr)) return 'docker-permission-denied';
  return 'docker-failed';
};

/**
 * The lines a container wrote between two moments. stdout and stderr come back on separate pipes, so they
 * are merged again by their timestamps.
 */
const readDockerLogs = async ({ container, since, until }, run = runDocker) => {
  if (!CONTAINER_NAME.test(container)) {
    return { lines: [], error: 'invalid-source' };
  }
  const args = ['logs', '--timestamps', '--since', toDockerTime(since), '--until', toDockerTime(until), container];
  try {
    const { stdout, stderr, truncated = false } = await run(args);
    const lines = [...parseDockerLines(stdout, 'stdout'), ...parseDockerLines(stderr, 'stderr')];
    lines.sort((a, b) => (a.time ?? Number.MIN_SAFE_INTEGER) - (b.time ?? Number.MIN_SAFE_INTEGER));
    return { lines, truncated, error: null };
  } catch (error) {
    return { lines: [], error: describeDockerError(error) };
  }
};

// "0.0.0.0:8080->80/tcp, [::]:8080->80/tcp, 0.0.0.0:9000-9001->9000-9001/tcp" -> [8080, 9000, 9001]
const parsePublishedPorts = (ports = '') => {
  const published = new Set();
  for (const [, first, last] of ports.matchAll(/:(\d+)(?:-(\d+))?->/g)) {
    // A container can publish thousands of ports as one range; the first ones are enough to recognize it.
    const end = Math.min(Number(last || first), Number(first) + 100);
    for (let port = Number(first); port <= end; port += 1) published.add(port);
  }
  return [...published];
};

/** The running containers, with the ports of this computer each one answers on. */
const listDockerContainers = async (run = runDocker) => {
  try {
    const { stdout } = await run(['ps', '--format', '{{.Names}}\t{{.Ports}}']);
    const containers = stdout.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
      const [name, ports] = line.split('\t');
      return { name: name.trim(), ports: parsePublishedPorts(ports) };
    });
    return { containers, error: null };
  } catch (error) {
    return { containers: [], error: describeDockerError(error) };
  }
};

module.exports = { readDockerLogs, listDockerContainers, parseDockerLines };
