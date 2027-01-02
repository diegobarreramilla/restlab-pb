const { randomUUID } = require('crypto');
const { readDockerLogs } = require('./docker');
const { fileSize, readFileSince } = require('./file');

const MAX_LINES = 2000;
const MAX_LINE_LENGTH = 4000;
// A server logs while it answers and a moment after; this is how long that moment is allowed to be.
const SETTLE_MS = 300;
// Clocks of the app and of a container differ by a little; the window opens this much earlier.
const CLOCK_SLACK_MS = 250;
const REQUEST_ID_HEADER = 'X-Request-Id';
const MARK_TTL_MS = 10 * 60 * 1000;
const MAX_MARKS = 500;

const READERS = { docker: readDockerLogs };

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A stack trace names the request only on its first line, so an indented line goes with the line before it.
const markRequestLines = (lines, requestId) => {
  let previous = false;
  return lines.map((line) => {
    const matched = line.text.includes(requestId) || (previous && /^\s/.test(line.text));
    previous = matched;
    return { ...line, matched };
  });
};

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
const createServerLogCollector = ({ sources, now = Date.now, settleMs = SETTLE_MS, readers = READERS } = {}) => {
  const marks = new Map();

  const forgetOldMarks = () => {
    const oldest = now() - MARK_TTL_MS;
    for (const [id, mark] of marks) {
      if (mark.startedAt < oldest || marks.size > MAX_MARKS) marks.delete(id);
    }
  };

  const mark = (collectionPath, requestId) => {
    const source = sources.get(collectionPath);
    if (!source) return null;
    forgetOldMarks();
    const id = randomUUID();
    marks.set(id, {
      source,
      requestId: source.requestIdHeader && typeof requestId === 'string' && requestId ? requestId : null,
      startedAt: now(),
      fileOffset: source.type === 'file' ? fileSize(source.path) ?? 0 : null
    });
    return { markId: id, requestIdHeader: source.requestIdHeader ? REQUEST_ID_HEADER : null };
  };

  const read = ({ source, startedAt, fileOffset }) => (source.type === 'file'
    ? readFileSince(source.path, fileOffset)
    : readers[source.type]({ source, since: startedAt - CLOCK_SLACK_MS, until: now() + CLOCK_SLACK_MS }));

  // `requestIdSent: false` when the request went out with the user's own id header instead of ours.
  const collect = async (markId, { requestIdSent = true } = {}) => {
    const entry = marks.get(markId);
    if (!entry) return { lines: [], truncated: false, error: 'mark-not-found', matchedCount: 0 };
    marks.delete(markId);

    await wait(settleMs);
    const requestId = requestIdSent ? entry.requestId : null;
    const result = await read(entry);

    const marked = requestId ? markRequestLines(result.lines, requestId) : result.lines;
    const { lines, truncated } = limitLines(marked);
    return {
      lines: lines.map(({ exact, ...line }) => line),
      truncated: truncated || Boolean(result.truncated),
      error: result.error,
      matchedCount: requestId ? lines.filter((line) => line.matched).length : 0
    };
  };

  return { mark, collect };
};

module.exports = { createServerLogCollector, MAX_LINES, REQUEST_ID_HEADER };
