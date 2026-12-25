import camelCase from 'lodash/camelCase';
import { SCRIPT_TYPES } from '@usebruno/common';
import { findItemInCollectionByPathname } from 'utils/collections';
import path, { normalizePath } from 'utils/common/path';
import i18n from 'src/i18n';

export const getErrorSourceTabUid = (source, item, collection) => {
  if (!source || !collection?.uid) return null;

  if (source.sourceType === 'collection') return collection.uid;
  if (source.sourceType === 'folder') return source.sourceUid || null;
  if (source.sourceType === 'request') return item.uid || null;

  return null;
};

const collectionFileNames = ['collection.bru', 'opencollection.yml'];

// Matches a folder.bru or folder.yml at any depth: 'folder.yml', 'users/folder.bru', but not 'myfolder.bru'
const folderYmlOrBruPattern = /(?:^|\/)folder\.(?:bru|yml)$/;

const getErrorSourceInfo = (filePath, collection) => {
  if (!filePath) return null;

  if (collectionFileNames.includes(filePath)) {
    return { sourceType: 'collection', label: i18n.t('COMMON.COLLECTION') };
  }

  if (!folderYmlOrBruPattern.test(filePath)) {
    return { sourceType: 'request', label: i18n.t('COMMON.REQUEST') };
  }

  // Located the way collectionAddFileEvent locates the folder a folder.bru or folder.yml belongs to
  const folder = findItemInCollectionByPathname(collection, path.dirname(path.join(collection.pathname, filePath)));

  if (!folder) {
    return { sourceType: 'folder', label: i18n.t('APP.FOLDER') };
  }

  return { sourceType: 'folder', label: i18n.t('APP.FOLDER_2', { name: folder.name }), sourceUid: folder.uid };
};

const SCRIPT_ERROR_LABEL_KEYS = {
  [SCRIPT_TYPES.PRE_REQUEST]: 'APP.SCRIPT_PRE_REQUEST',
  [SCRIPT_TYPES.POST_RESPONSE]: 'APP.SCRIPT_POST_RESPONSE',
  [SCRIPT_TYPES.TEST]: 'APP.SCRIPT_TEST',
  [SCRIPT_TYPES.BEFORE_CALL_START]: 'APP.SCRIPT_BEFORE_CALL_START',
  [SCRIPT_TYPES.BEFORE_MESSAGE_SEND]: 'APP.SCRIPT_BEFORE_MESSAGE_SEND',
  [SCRIPT_TYPES.AFTER_MESSAGE_RECEIVE]: 'APP.SCRIPT_AFTER_MESSAGE_RECEIVE',
  [SCRIPT_TYPES.AFTER_CALL_END]: 'APP.SCRIPT_AFTER_CALL_END'
};

export const ERROR_DETAILS_HEADING_KEYS = {
  script: 'APP.STACK_TRACE'
};

const getScriptErrors = (item, collection) => Object.entries(SCRIPT_ERROR_LABEL_KEYS)
  .map(([scriptType, labelKey]) => {
    const label = i18n.t(labelKey);
    const keyPrefix = camelCase(scriptType);
    const message = item[`${keyPrefix}ScriptErrorMessage`];
    if (!message) return null;

    const errorContext = item[`${keyPrefix}ScriptErrorContext`];
    const entry = { id: scriptType, kind: 'script', scriptType, title: i18n.t('APP.SCRIPT_ERROR', { label }), label, message, preview: message.split(/\r?\n/, 1)[0] };

    if (!errorContext) {
      return { ...entry, source: null, errorType: null, filePath: null, line: null, location: null, lines: null, details: null, displayMessage: message, clipboardText: message };
    }

    const filePath = errorContext.filePath ? normalizePath(errorContext.filePath) : null;
    const line = typeof errorContext.errorLine === 'number' ? errorContext.errorLine : null;
    const location = line === null ? filePath : `${filePath}:${line}`;
    const errorType = errorContext.errorType || 'Error';
    const details = errorContext.stack || null;
    const displayMessage = `${errorType}: ${message}`;

    return {
      ...entry,
      source: getErrorSourceInfo(filePath, collection),
      errorType,
      filePath,
      line,
      location,
      lines: errorContext.lines || null,
      details,
      displayMessage,
      get clipboardText() {
        return [
          filePath && i18n.t('APP.FILE_LOCATION', { location }),
          displayMessage,
          details && `${i18n.t(ERROR_DETAILS_HEADING_KEYS.script)}:\n${details}`
        ]
          .filter(Boolean)
          .join('\n\n');
      }
    };
  })
  .filter(Boolean);

const ERROR_GETTERS = [getScriptErrors];
export const getResponsePaneErrors = (item, collection) => ERROR_GETTERS.flatMap((getErrors) => getErrors(item, collection));
