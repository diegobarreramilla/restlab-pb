const fs = require('fs');

const MAX_READ_BYTES = 1024 * 1024;

const fileSize = (filePath) => {
  try {
    const stats = fs.statSync(filePath);
    return stats.isFile() ? stats.size : null;
  } catch (error) {
    return null;
  }
};

/**
 * What a log file gained since a mark. A file smaller than at the mark was rotated or truncated, so it is
 * read from the start. Past MAX_READ_BYTES only the newest part is kept, since the end is nearest the answer.
 */
const readFileSince = (filePath, offset) => {
  const size = fileSize(filePath);
  if (size === null) return { lines: [], truncated: false, error: 'file-not-found' };

  let start = size < offset ? 0 : offset;
  let truncated = false;
  if (size - start > MAX_READ_BYTES) {
    start = size - MAX_READ_BYTES;
    truncated = true;
  }
  const length = size - start;
  if (length === 0) return { lines: [], truncated: false, error: null };

  const buffer = Buffer.alloc(length);
  try {
    const descriptor = fs.openSync(filePath, 'r');
    try {
      fs.readSync(descriptor, buffer, 0, length, start);
    } finally {
      fs.closeSync(descriptor);
    }
  } catch (error) {
    return { lines: [], truncated: false, error: 'file-unreadable' };
  }

  const lines = buffer.toString('utf8').split(/\r\n|\r|\n/).filter(Boolean);
  // Starting mid-file can cut the first line in half.
  if (truncated) lines.shift();
  return { lines: lines.map((text) => ({ time: null, stream: 'file', text })), truncated, error: null };
};

module.exports = { fileSize, readFileSince, MAX_READ_BYTES };
