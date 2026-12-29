const fs = require('fs');
const path = require('path');
const { dialog } = require('electron');
const { t } = require('../../i18n');
const { oneLine } = require('../../utils/one-line');

// Collections whose files outside their folder the user agreed to send, until Routejay closes.
const approvedCollections = new Set();

const resolveFromCollection = (filePath, collectionPath) => {
  const trimmed = String(filePath).trim();
  return path.isAbsolute(trimmed) ? path.resolve(trimmed) : path.resolve(collectionPath, trimmed);
};

// A link in the collection can lead anywhere, so what counts is the file it reaches.
const relativeToFolder = (filePath, folder) => {
  try {
    return path.relative(fs.realpathSync(folder), fs.realpathSync(filePath));
  } catch (error) {
    return path.relative(path.resolve(folder), filePath);
  }
};

const isInside = (filePath, folder) => {
  const relative = relativeToFolder(filePath, folder);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
};

/**
 * The files a request is about to upload that lie outside its collection's folder. A collection can name any
 * path on the disk (`~/.ssh/id_rsa`), so one received from someone else could send a private file on Send.
 */
const findFilesOutsideCollection = ({ requestData, bodyFile, collectionPath }) => {
  const files = [];
  if (Array.isArray(requestData)) {
    requestData
      .filter((param) => param && param.type === 'file')
      .forEach((param) => {
        const values = Array.isArray(param.value) ? param.value : [param.value];
        values.filter((value) => typeof value === 'string' && value.trim()).forEach((value) => files.push(value));
      });
  }
  if (typeof bodyFile === 'string' && bodyFile.trim()) files.push(bodyFile);

  const outside = files
    .map((file) => resolveFromCollection(file, collectionPath))
    .filter((file) => !isInside(file, collectionPath));
  return [...new Set(outside)];
};

const selectedBodyFilePath = (item) => {
  const body = (item.draft ? item.draft.request : item.request)?.body;
  if (body?.mode !== 'file' || !Array.isArray(body.file)) return null;
  return body.file.find((param) => param.selected)?.filePath || null;
};

/**
 * Asks once per collection, until Routejay closes, before files outside its folder are uploaded. Resolves to
 * whether the request may go out.
 *
 * It has to be asked twice for each request. Before its pre-request script, which can read the body file and send
 * it on its own. And after it, with the multipart fields the script left, their variables already replaced.
 */
const confirmFilesOutsideCollection = async ({ mainWindow, item, requestData, collection }) => {
  const collectionPath = collection.pathname;
  if (!collectionPath || approvedCollections.has(collectionPath)) return true;

  const files = findFilesOutsideCollection({ requestData, bodyFile: selectedBodyFilePath(item), collectionPath });
  if (files.length === 0) return true;
  // e2e runs upload fixture files from outside the temporary collection and cannot answer a native dialog.
  if (process.env.PLAYWRIGHT === 'true') return true;

  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    buttons: [t('FILES_OUTSIDE_COLLECTION.SEND'), t('FILES_OUTSIDE_COLLECTION.CANCEL')],
    defaultId: 1,
    cancelId: 1,
    message: t(files.length === 1 ? 'FILES_OUTSIDE_COLLECTION.MESSAGE_ONE_FILE' : 'FILES_OUTSIDE_COLLECTION.MESSAGE_SEVERAL_FILES', {
      count: files.length,
      collection: oneLine(collection.name)
    }),
    detail: `${files.map(oneLine).join('\n')}\n\n${t('FILES_OUTSIDE_COLLECTION.DETAIL')}`
  });
  if (response !== 0) return false;

  approvedCollections.add(collectionPath);
  return true;
};

module.exports = {
  findFilesOutsideCollection,
  confirmFilesOutsideCollection
};
