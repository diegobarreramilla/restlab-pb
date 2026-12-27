const fs = require('node:fs');
const path = require('node:path');
const { getStatements, transaction } = require('../sqlite');
const { sha256, idForAbsolutePath } = require('../../utils/mount');

// TODO: Check for trigger (ON UPDATE) and then see if we can use that to update updated_at

// The coarsest file dates in use are FAT's two seconds; the extra one covers updated_at being whole seconds.
const DATE_GRANULARITY_SECONDS = 3n;
const NANOSECONDS = 1_000_000_000n;
const FILES_AT_ONCE = 64;

const statFile = async (file) => {
  try {
    const { mtimeNs, ctimeNs, size } = await fs.promises.stat(file.absolutePath, { bigint: true });
    return { ...file, mtime: mtimeNs, ctime: ctimeNs, size };
  } catch (err) {
    return null;
  }
};

const statFiles = async (files) => (await Promise.all(files.map(statFile))).filter(Boolean);

const hasSameStats = (row, file) => row.mtime === file.mtime && row.ctime === file.ctime && row.size === file.size;

// A second write within the same tick of the clock leaves the same dates, so a file stored
// right after being written can only be told apart by its content.
const wasStoredJustAfterWriting = (row) => {
  const lastTouched = (row.mtime > row.ctime ? row.mtime : row.ctime) / NANOSECONDS;
  return row.updatedAt - lastTouched < DATE_GRANULARITY_SECONDS;
};

const hasSameContent = async (row, file) => {
  if (row.size !== null && row.size !== file.size) return false;
  try {
    return sha256(await fs.promises.readFile(file.absolutePath)) === row.hash;
  } catch (err) {
    return false;
  }
};

class FileIndex {
  #statements;
  #applicationVersion;

  constructor() {
    this.#statements = getStatements();
    this.#applicationVersion = require('electron').app.getVersion();
  }

  // Sorts the files of a collection (as returned by statFiles) into those whose stored
  // content is still good, those to parse, and the stored ones that are no longer there.
  async status(collectionPath, files) {
    const metadata = this.#loadMetadata(collectionPath);
    const unchanged = [];
    const changed = [];
    const toCompare = [];

    for (const file of files) {
      const row = metadata.get(file.relativePath);
      metadata.delete(file.relativePath);

      if (!row || row.applicationVersion !== this.#applicationVersion) changed.push(file);
      else if (hasSameStats(row, file) && !wasStoredJustAfterWriting(row)) unchanged.push(file);
      else toCompare.push({ row, file });
    }

    const sameContent = [];
    for (let start = 0; start < toCompare.length; start += FILES_AT_ONCE) {
      await Promise.all(toCompare.slice(start, start + FILES_AT_ONCE).map(async ({ row, file }) => {
        (await hasSameContent(row, file) ? sameContent : changed).push(file);
      }));
    }
    if (sameContent.length > 0) this.#refreshStats(collectionPath, sameContent);

    return { unchanged: [...unchanged, ...sameContent], changed, removed: [...metadata.keys()] };
  }

  clearCollection(collectionPath) {
    this.#statements.execute('file_index_clear_collection', { collection_path: collectionPath });
  }

  entries(collectionPath) {
    const rows = this.#statements.execute('file_index_content_for_collection', {
      collection_path: collectionPath,
      application_version: this.#applicationVersion
    });
    return new Map(rows.map(({ relativePath, data, raw }) => [relativePath, { data: JSON.parse(data), raw }]));
  }

  stage(collectionPath, { relativePath, mtime, ctime, size, hash, data, raw }) {
    this.#statements.execute('file_index_upsert', {
      collection_path: collectionPath,
      relative_path: relativePath,
      id: idForAbsolutePath(path.join(collectionPath, relativePath)),
      mtime,
      ctime,
      size,
      hash,
      data: JSON.stringify(data),
      raw,
      application_version: this.#applicationVersion
    });
  }

  unstage(collectionPath, relativePath) {
    this.#statements.execute('file_index_delete_entry', { collection_path: collectionPath, relative_path: relativePath });
  }

  stageParsed(collectionPath, absolutePath, content, data) {
    const relativePath = this.#relativePathInside(collectionPath, absolutePath);
    if (!relativePath) return;
    const { mtimeNs, ctimeNs, size } = fs.statSync(absolutePath, { bigint: true });
    const bytes = fs.readFileSync(absolutePath);
    // Written again since it was parsed: storing it would tie the old data to the new file.
    if (bytes.toString('utf8') !== content) return;
    this.stage(collectionPath, {
      relativePath,
      mtime: mtimeNs,
      ctime: ctimeNs,
      size,
      hash: sha256(bytes),
      raw: content,
      data
    });
  }

  unstagePath(collectionPath, absolutePath) {
    const relativePath = this.#relativePathInside(collectionPath, absolutePath);
    if (relativePath) this.unstage(collectionPath, relativePath);
  }

  #relativePathInside(collectionPath, absolutePath) {
    const relativePath = path.relative(collectionPath, absolutePath);
    const escapesRoot = relativePath === '..' || relativePath.startsWith(`..${path.sep}`);
    return escapesRoot || path.isAbsolute(relativePath) ? null : relativePath;
  }

  transaction(callback) {
    return transaction(callback);
  }

  #refreshStats(collectionPath, files) {
    transaction(() => {
      for (const { relativePath, mtime, ctime, size } of files) {
        this.#statements.execute('file_index_refresh_stats', {
          collection_path: collectionPath,
          relative_path: relativePath,
          mtime,
          ctime,
          size
        });
      }
    });
  }

  #loadMetadata(collectionPath) {
    const rows = this.#statements.execute('file_index_metadata_for_collection', {
      collection_path: collectionPath
    });
    return new Map(rows.map((row) => [row.relativePath, row]));
  }
}

module.exports = {
  FileIndex,
  statFiles
};
