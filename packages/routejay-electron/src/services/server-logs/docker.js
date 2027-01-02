const { runTool, splitTimestamp, LOCAL_TIMEOUT_MS } = require('./tool');
const { CONTAINER_NAME } = require('./sources');

const runDocker = (args) => runTool('docker', args, { timeout: LOCAL_TIMEOUT_MS });

const toDockerTime = (ms) => (ms / 1000).toFixed(3);

// A line without a timestamp takes the time of the line before it, so sorting keeps it where it was written.
const parseDockerLines = (output, stream) => {
  const lines = [];
  let previous = { time: null, exact: null };
  for (const raw of output.split(/\r\n|\r|\n/)) {
    if (!raw) continue;
    // `docker logs --timestamps` starts every line with its time.
    const stamped = splitTimestamp(raw);
    if (stamped?.time) previous = stamped;
    lines.push({ time: previous.time, exact: previous.exact, stream, text: stamped ? stamped.text : raw });
  }
  return lines;
};

const describeDockerError = (error) => {
  if (error.code === 'ENOENT') return 'docker-not-found';
  if (error.killed) return 'docker-timeout';
  const stderr = String(error.stderr || '');
  if (/no such container/i.test(stderr)) return 'container-not-found';
  if (/cannot connect to the docker daemon|is the docker daemon running|error during connect|failed to connect to the docker api/i.test(stderr)) return 'docker-not-running';
  if (/permission denied/i.test(stderr)) return 'docker-permission-denied';
  return 'docker-failed';
};

/**
 * The lines a container wrote between two moments. stdout and stderr come back on separate pipes, so they
 * are merged again by their timestamps.
 */
const readDockerLogs = async ({ source: { container }, since, until }, run = runDocker) => {
  if (!CONTAINER_NAME.test(container)) {
    return { lines: [], error: 'invalid-source' };
  }
  const args = ['logs', '--timestamps', '--since', toDockerTime(since), '--until', toDockerTime(until), container];
  try {
    const { stdout, stderr, truncated = false } = await run(args);
    const lines = [...parseDockerLines(stdout, 'stdout'), ...parseDockerLines(stderr, 'stderr')];
    lines.sort((a, b) => (a.exact ?? 0) - (b.exact ?? 0));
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
