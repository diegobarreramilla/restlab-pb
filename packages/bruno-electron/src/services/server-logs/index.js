const { randomUUID } = require('crypto');
const { readDockerLogs } = require('./docker');
const { fileSize, readFileSince } = require('./file');

const MAX_LINES = 2000;
const MAX_LINE_LENGTH = 4000;
// A server logs while it answers and a moment after; this is how long that moment is allowed to be.
const SETTLE_MS = 300;
// Clocks of the app and of a container differ by a little; the window opens this much earlier.
const CLOCK_SLACK_MS = 250;
const MARK_TTL_MS = 10 * 60 * 1000;
const MAX_MARKS = 500;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const limitLines = (lines) => {
  const truncated = lines.length > MAX_LINES;
  const kept = truncated ? lines.slice(lines.length - MAX_LINES) : lines;
  return {
    truncated,
    lines: kept.map((line) => (line.text.length > MAX_LINE_LENGTH ? { ...line, text: `${line.text.slice(0, MAX_LINE_LENGTH)}…` } : line))
  };
};

/**
 * Collects what a collection's server wrote while one request was being answered. A mark is taken just
 * before sending and the lines are collected once the answer arrives, so only that window is read.
 * Nothing is watched in between: a container's logs are asked for by time and a file is read from the size
 * it had at the mark.
 */
const createServerLogCollector = ({ sources, now = Date.now, settleMs = SETTLE_MS, readDocker = readDockerLogs } = {}) => {
  const marks = new Map();

  const forgetOldMarks = () => {
    const oldest = now() - MARK_TTL_MS;
    for (const [id, mark] of marks) {
      if (mark.startedAt < oldest || marks.size > MAX_MARKS) marks.delete(id);
    }
  };

  const mark = (collectionPath) => {
    const source = sources.get(collectionPath);
    if (!source) return null;
    forgetOldMarks();
    const id = randomUUID();
    marks.set(id, {
      source,
      startedAt: now(),
      fileOffset: source.type === 'file' ? fileSize(source.path) ?? 0 : null
    });
    return id;
  };

  const collect = async (markId) => {
    const entry = marks.get(markId);
    if (!entry) return { lines: [], truncated: false, error: 'mark-not-found', source: null };
    marks.delete(markId);

    await wait(settleMs);
    const { source, startedAt, fileOffset } = entry;
    const result = source.type === 'docker'
      ? await readDocker({ container: source.container, since: startedAt - CLOCK_SLACK_MS, until: now() })
      : readFileSince(source.path, fileOffset);

    const { lines, truncated } = limitLines(result.lines);
    return { lines, truncated: truncated || Boolean(result.truncated), error: result.error, source, startedAt };
  };

  return { mark, collect };
};

module.exports = { createServerLogCollector, MAX_LINES, MAX_LINE_LENGTH };
