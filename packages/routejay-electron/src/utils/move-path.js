const path = require('path');
const os = require('os');
const fs = require('fs-extra');
const fsPromises = require('fs/promises');
const { t, translatedError } = require('../i18n');
const { canonicalPath, isWindowsOS, removeWithRetry } = require('./filesystem');

const RENAME_RETRY_DELAYS_MS = [50, 100, 200];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Windows refuses to rename or delete what another program has open, and to rename a folder while a
// folder inside it is being watched, as the app does with every open collection.
const isBlockedByOpenFile = (error) => isWindowsOS() && ['EPERM', 'EBUSY', 'EACCES'].includes(error.code);

const describeError = (error, pathname) =>
  isBlockedByOpenFile(error)
    ? translatedError('PathInUse', 'ERRORS.PATH_IN_USE', { name: path.basename(pathname) })
    : error;

const removeLeftover = (target) =>
  removeWithRetry(target).catch((error) => console.error(`Could not remove ${target}:`, error));

const renameWithRetry = async (source, destination) => {
  for (const delay of RENAME_RETRY_DELAYS_MS) {
    try {
      return await fsPromises.rename(source, destination);
    } catch (error) {
      if (!isBlockedByOpenFile(error)) throw error;
      await wait(delay);
    }
  }
  return fsPromises.rename(source, destination);
};

/**
 * Copies `source` to `destination` and deletes the original only once the copy is complete. If that fails,
 * whatever was already deleted goes back to its place.
 */
const copyThenRemove = async (source, destination) => {
  // When only the casing of the name changes, the destination is the source itself on Windows and macOS
  const onlyCasingChanges = canonicalPath(source) === canonicalPath(destination);
  const stagingDir = onlyCasingChanges ? await fsPromises.mkdtemp(path.join(os.tmpdir(), 'routejay-move-')) : null;
  const copy = stagingDir ? path.join(stagingDir, path.basename(destination)) : destination;
  const leftover = stagingDir ?? destination;

  try {
    await fs.copy(source, copy, { overwrite: false, errorOnExist: true });
  } catch (error) {
    await removeLeftover(leftover);
    throw error;
  }

  let isSourceRemoved = false;
  try {
    await removeWithRetry(source);
    isSourceRemoved = true;
    if (stagingDir) await fs.copy(copy, destination);
  } catch (error) {
    try {
      await fs.copy(copy, source, { overwrite: isSourceRemoved });
    } catch (restoreError) {
      console.error(`Could not put back ${source}:`, restoreError);
      throw translatedError('PathNotRestored', 'ERRORS.PATH_NOT_RESTORED', { pathname: source, copyPathname: copy });
    }
    await removeLeftover(leftover);
    throw error;
  }

  if (stagingDir) await removeLeftover(stagingDir);
};

/**
 * Moves a file or a folder, creating the destination's parent if needed. All or nothing: when it throws,
 * `source` is as it was and nothing is left in `destination`. Never overwrites an existing destination.
 */
const movePath = async (source, destination) => {
  if (source === destination) return;

  const realSource = canonicalPath(source);
  const realDestination = path.join(canonicalPath(path.dirname(destination)), path.basename(destination));
  if (realDestination.startsWith(realSource + path.sep)) {
    throw new Error(t('ERRORS.CANNOT_COPY_A_PATH_INTO_ITSELF_OR_A'));
  }
  if (fs.existsSync(destination) && canonicalPath(destination) !== realSource) {
    throw translatedError('AlreadyExists', 'ERRORS.PATH_ALREADY_EXISTS', { targetPathname: destination });
  }

  await fsPromises.mkdir(path.dirname(destination), { recursive: true });

  try {
    await renameWithRetry(source, destination);
  } catch (error) {
    if (error.code !== 'EXDEV' && !isBlockedByOpenFile(error)) throw error;

    try {
      await copyThenRemove(source, destination);
    } catch (copyError) {
      throw describeError(copyError, source);
    }
  }
};

/** Deletes a file or a folder. On Windows it is all or nothing, even with one of its files open elsewhere. */
const deletePath = async (target) => {
  if (!isWindowsOS() || !fs.lstatSync(target).isDirectory()) {
    try {
      return await removeWithRetry(target);
    } catch (error) {
      throw describeError(error, target);
    }
  }

  const stagingDir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'routejay-delete-'));
  try {
    await movePath(target, path.join(stagingDir, path.basename(target)));
  } catch (error) {
    // A copy that could not be put back is all that is left of the folder
    if (error.name !== 'PathNotRestoredError') await removeLeftover(stagingDir);
    throw error;
  }
  await removeLeftover(stagingDir);
};

/** Writes `content` to `newPath` and deletes `oldPath`. When it throws, `oldPath` is as it was. */
const replaceWithNewFile = async (oldPath, newPath, content) => {
  try {
    await fsPromises.writeFile(newPath, content, { flag: 'wx' });
    await deletePath(oldPath);
  } catch (error) {
    // With EEXIST the file in newPath is somebody else's
    if (error.code !== 'EEXIST') await removeLeftover(newPath);
    throw error;
  }
};

module.exports = { movePath, deletePath, replaceWithNewFile };
