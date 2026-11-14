const fs = require('fs');
const path = require('path');

/**
 * Keeps the unsaved changes of requests on disk, outside the collection, so they survive the app closing
 * unexpectedly. The renderer sends the full set every time it changes; an empty set removes the file.
 */

const FILE_NAME = 'unsaved-drafts.json';
// A set larger than this is not kept: recovering edits must never make the app slow to type in.
const MAX_BYTES = 20 * 1024 * 1024;

const isPlainObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// A request that was never saved: the whole request and where it belongs.
const isTransientEntry = (entry) => {
  const kept = entry.transient;
  if (!isPlainObject(kept) || !isPlainObject(kept.item) || !isPlainObject(kept.item.request)) return false;
  if (typeof kept.item.filename !== 'string' || typeof kept.item.type !== 'string') return false;
  const home = kept.scratchOf || kept.collectionPathname;
  return typeof home === 'string' && path.isAbsolute(home);
};

/** Keeps only entries of the expected shape: an absolute request path mapped to its saved and edited versions, or to a never-saved request. */
const sanitizeDrafts = (drafts) => {
  if (!isPlainObject(drafts)) return {};
  const clean = {};
  for (const [pathname, entry] of Object.entries(drafts)) {
    if (!path.isAbsolute(pathname) || !isPlainObject(entry)) continue;
    if (isTransientEntry(entry)) {
      clean[pathname] = { transient: entry.transient };
    } else if (isPlainObject(entry.draft) && isPlainObject(entry.base)) {
      clean[pathname] = { base: entry.base, draft: entry.draft };
    }
  }
  return clean;
};

const createUnsavedDraftsStore = (directory) => {
  const filePath = path.join(directory, FILE_NAME);

  const read = () => {
    try {
      return sanitizeDrafts(JSON.parse(fs.readFileSync(filePath, 'utf8')).drafts);
    } catch (error) {
      return {};
    }
  };

  const write = (drafts) => {
    const clean = sanitizeDrafts(drafts);
    if (Object.keys(clean).length === 0) {
      fs.rmSync(filePath, { force: true });
      return;
    }
    const content = JSON.stringify({ drafts: clean });
    if (Buffer.byteLength(content) > MAX_BYTES) return;

    // Written beside the file and renamed over it, so a crash mid-write cannot leave half a file.
    const temporaryPath = `${filePath}.tmp`;
    fs.writeFileSync(temporaryPath, content);
    fs.renameSync(temporaryPath, filePath);
  };

  return { read, write };
};

module.exports = { createUnsavedDraftsStore, sanitizeDrafts };
