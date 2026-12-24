const extract = require('extract-zip');

const FILE_TYPE_MASK = 0o170000;
const SYMLINK = 0o120000;
const REGULAR_FILE = 0o100644;

const asRegularFile = (entry) => {
  const mode = (entry.externalFileAttributes >>> 16) & 0xffff;
  if ((mode & FILE_TYPE_MASK) === SYMLINK) entry.externalFileAttributes = REGULAR_FILE * 0x10000;
};

/**
 * Extract a zip that may come from anyone. A link inside it could point outside `dir`, and a later entry with
 * the same name would then be written through it while the zip is still being extracted. Links are therefore
 * written as small text files that hold their target, which is what git does where links are not available.
 */
const extractZip = (zipFilePath, dir) => extract(zipFilePath, { dir, onEntry: asRegularFile });

module.exports = { extractZip };
