import { collectionSchema, environmentSchema, itemSchema } from '@routejay/schema';
import { parseQueryParams, extractPromptVariables, getDataTypeFromValue, getGlobalEnvironmentUids, hasProductionGlobal, isProductionEnvironment, mayChangeData, nextCopyName, resolveEnvironmentInheritance } from '@routejay/common/utils';
import { DEFAULT_HTTP_ITEM_SETTINGS } from '@routejay/common';
import { REQUEST_TYPES, DEFAULT_COLLECTION_FORMAT, VARIABLE_ADD_SCOPES } from 'utils/common/constants';
import cloneDeep from 'lodash/cloneDeep';
import { cloneForSending } from 'utils/collections/clone-for-sending';
import filter from 'lodash/filter';
import find from 'lodash/find';
import get from 'lodash/get';
import map from 'lodash/map';
import pick from 'lodash/pick';
import set from 'lodash/set';
import trim from 'lodash/trim';
import path, { normalizePath, isPathExternalToBasePath } from 'utils/common/path';
import { insertTaskIntoQueue } from 'providers/ReduxStore/slices/app';
import toast from 'react-hot-toast';
import IpcErrorModal from 'components/Errors/IpcErrorModal/index';
import SaveFileErrorModal from 'components/Errors/SaveFileErrorModal/index';
import {
  findCollectionByUid,
  findEnvironmentInCollection,
  findItemInCollection,
  findParentItemInCollection,
  isItemAFolder,
  refreshUidsInItem,
  isItemARequest,
  flattenItems,
  hasRequestChanges,
  getAllVariables,
  transformRequestToSaveToFilesystem,
  transformCollectionRootToSave,
  resolveEnabledVariable,
  buildSidebarEntries,
  getVisibleSidebarUidsInOrder,
  generateTransientRequestName,
  isPutObjectPresignedUrl,
  getDefaultRequestPaneTab
} from 'utils/collections';
import { uuid, waitForNextTick } from 'utils/common';
import { readSourceValue, writeSourceValue, splitSchemePrefix, suggestSecretVariableName, uniqueVariableName } from 'utils/secret-variables';
import { addRequestIdHeader } from 'utils/server-logs';
import { SECURITY_FOLDER_NAME, buildSecurityProbeRequest, findSecurityFolder } from 'utils/security-probes';
import { cancelNetworkRequest, connectWS, sendGrpcRequest, sendNetworkRequest, sendWsRequest } from 'utils/network/index';
import { formatIpcError, isIpcErrorOfKind } from 'utils/common/error';
import { callIpc } from 'utils/common/ipc';
import { findAgentRequest, findLastFailure, isFailure, responseOutcome, sendFingerprint, sendProgress } from 'utils/agent-server';
import { isEnvironmentValidationError } from 'utils/environments';
import i18n from 'src/i18n';
import { collectAgentReportRequest } from 'utils/agent-report';
import { withServerLogs } from 'utils/agent-report/with-server-logs';
import { withCodeTrace } from 'utils/code-trace';
import { findCodeDrift, requestWithFix } from 'utils/code-drift';
import { findCollectionProblems } from 'utils/collection-check';
import { threadOf } from 'utils/journey';
import { checkCode, describeCheck, hasCheck, withCheck } from 'utils/response-check';
import { secretValuesOf } from 'utils/response-check/secret-values';
import { changesToConnect } from 'utils/journey/connections';
import { listComparableSends } from 'utils/response-compare';
import { splitTypedUrl } from 'utils/openapi-routes';
import routejayClipboard from 'utils/routejay-clipboard';

import {
  collectionAddEnvFileEvent as _collectionAddEnvFileEvent,
  createCollection as _createCollection,
  removeCollection as _removeCollection,
  selectEnvironment as _selectEnvironment,
  applyDefaultEnvironment as _applyDefaultEnvironment,
  sortCollections as _sortCollections,
  updateCollectionMountStatus,
  moveCollection,
  deleteItem as _deleteItemFromState,
  routejayConfigUpdateEvent as _routejayConfigUpdateEvent,
  workspaceEnvUpdateEvent,
  requestCancelled,
  resetRunResults,
  resetCollectionRunner,
  responseReceived,
  serverLogsStarted,
  serverLogsCollected,
  updateLastAction,
  setCollectionSecurityConfig,
  updateCollectionVersion as _updateCollectionVersion,
  collectionAddOauth2CredentialsByUrl,
  collectionClearOauth2CredentialsByUrlAndCredentialsId,
  initRunRequestEvent,
  agentChangeProposed,
  updateRequestTests,
  driftFixApplied,
  connectionsApplied,
  updateRunnerConfiguration as _updateRunnerConfiguration,
  updateRunnerChoice,
  updateRunnerData,
  updateActiveConnections,
  saveRequest as _saveRequest,
  saveEnvironment as _saveEnvironment,
  saveEnvironmentExtends as _saveEnvironmentExtends,
  updateEnvironmentColor as _updateEnvironmentColor,
  saveCollectionDraft,
  saveFolderDraft,
  addVar,
  updateVar,
  deleteVar,
  addFolderVar,
  updateFolderVar,
  deleteFolderVar,
  addCollectionVar,
  updateCollectionVar,
  deleteCollectionVar,
  clearEnvironmentsDraft,
  scriptUpdateCollectionVars,
  setScriptCollVarBaseline,
  _clearScriptCollectionBaselines,
  addTransientDirectory,
  addSaveTransientRequestModal,
  updatePathParam,
  toggleCollection,
  expandCollection,
  expandItem,
  setSidebarSelection
} from './index';

import { each } from 'lodash';
import { closeAllCollectionTabs, closeTabs as _closeTabs, focusTab, reopenLastClosedTab, restoreTabs, setSidebarRevealRequest, updateRequestPaneTab, updateResponsePaneTab } from 'providers/ReduxStore/slices/tabs';
import { clearOpenApiSyncTabState } from 'providers/ReduxStore/slices/openapi-sync';
import { removeCollectionFromWorkspace } from 'providers/ReduxStore/slices/workspaces';
import { resolveRequestFilename } from 'utils/common/platform';
import { interpolateUrl, parsePathParams, splitOnFirst } from 'utils/url/index';
import { sendCollectionOauth2Request as _sendCollectionOauth2Request } from 'utils/network/index';
import {
  getGlobalEnvironmentVariables,
  findCollectionByPathname,
  getReorderedItemsInTargetDirectory,
  resetSequencesInFolder,
  getReorderedItemsInSourceDirectory,
  calculateDraggedItemNewPathname,
  transformFolderRootToSave,
  getTreePathFromCollectionToItem,
  mergeHeaders,
  isPathOrDescendant,
  isCollectionItemCollapsed
} from 'utils/collections/index';
import { sanitizeName } from 'utils/common/regex';
import { applyScriptEnvVars, getScriptModifiedKeys, writesCollidingSecrets, duplicateSecretNamesError, EnvironmentValidationError } from 'utils/environments';
import { getInvalidVariableNames, invalidVariableNamesError } from 'utils/common/variables';
import { safeParseJSON, safeStringifyJSON } from 'utils/common/index';
import { resolveInheritedAuth } from 'utils/auth';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { updateSettingsSelectedTab } from './index';
import { migrationStarted, migrationCancelRequested, migrationEnded } from 'providers/ReduxStore/slices/collection-migration';
import { flushSnapshotNow } from 'providers/ReduxStore/middlewares/snapshot/middleware';
import { saveGlobalEnvironment, clearGlobalEnvironmentDraft, _clearScriptGlobalEnvBaseline } from 'providers/ReduxStore/slices/global-environments';
import { getTabToFocusForCurrentWorkspace } from 'providers/ReduxStore/slices/workspaces/getTabToFocusForCurrentWorkspace';
import { clearPersistedScope } from 'hooks/usePersistedState/PersistedScopeProvider';
import {
  getCollectionEnvironmentPath,
  findCollectionEnvironmentFromSnapshot,
  hydrateCollectionTabs,
  hydrateSnapshotLookups
} from 'utils/snapshot';

export const renameCollection = (newName, collectionUid) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);

  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }
    const { ipcRenderer } = window;
    ipcRenderer.invoke('renderer:rename-collection', newName, collection.pathname).then(resolve).catch(reject);
  });
};

export const saveRequest = (itemUid, collectionUid, silent = false) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  const tempDirectory = state.collections.tempDirectories?.[collectionUid];
  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const collectionCopy = cloneDeep(collection);
    const item = findItemInCollection(collectionCopy, itemUid);
    if (!item) {
      return reject(new Error(i18n.t('ERRORS.NOT_ABLE_TO_LOCATE_ITEM')));
    }

    const isTransient = tempDirectory && item.pathname.startsWith(tempDirectory);
    if (isTransient) {
      dispatch(addSaveTransientRequestModal({ item, collection }));
      return reject();
    }

    const itemToSave = transformRequestToSaveToFilesystem(item);
    const { ipcRenderer } = window;

    itemSchema
      .validate(itemToSave)
      .then((validatedItem) => ipcRenderer.invoke('renderer:save-request', item.pathname, validatedItem, collection.format))
      .then(() => {
        if (!silent) {
          toast.success(i18n.t('REDUX_STORE.REQUEST_SAVED_SUCCESSFULLY'));
        }
        dispatch(
          _saveRequest({
            itemUid,
            collectionUid
          })
        );
      })
      .then(resolve)
      .catch((err) => {
        toast.error(err.message || i18n.t('REDUX_STORE.FAILED_TO_SAVE_REQUEST'));
        reject(err);
      });
  });
};

export const saveFile = (content, itemUid, collectionUid, silent = false) => async (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  const tempDirectory = state.collections.tempDirectories?.[collectionUid];

  if (!collection) {
    throw new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND'));
  }

  const collectionCopy = cloneDeep(collection);
  const item = findItemInCollection(collectionCopy, itemUid);

  // Item is not used to save the bru file
  // This is to validate if the bru content is associated with a valid item
  if (!item) {
    throw new Error(i18n.t('ERRORS.NOT_ABLE_TO_LOCATE_ITEM'));
  }

  const isTransient = tempDirectory && item.pathname.startsWith(tempDirectory);
  if (isTransient) {
    if (!silent) {
      dispatch(addSaveTransientRequestModal({ item, collection }));
    }
    throw new Error(i18n.t('ERRORS.CANNOT_SAVE_TRANSIENT_REQUEST'));
  }

  const { ipcRenderer } = window;
  try {
    if (['http-request', 'graphql-request'].includes(item?.type)) {
      const json = await ipcRenderer.invoke('renderer:convert-to-json', item, content, collection.format);
      delete json.isTransient;
      await itemSchema.validate(json);
    }
  } catch (err) {
    if (!silent) {
      toast.custom(<SaveFileErrorModal error={err.message} />);
    }
    throw err;
  }

  try {
    await ipcRenderer.invoke('renderer:save-file', item.pathname, content);
    if (!silent) {
      toast.success(i18n.t('REDUX_STORE.FILE_SAVED_SUCCESSFULLY'));
    }
  } catch (err) {
    if (!silent) {
      toast.error(i18n.t('REDUX_STORE.FAILED_TO_SAVE_FILE'));
    }
    throw err;
  }
};

export const saveMultipleRequests = (items) => (dispatch, getState) => {
  const state = getState();
  const { collections } = state.collections;

  return new Promise((resolve, reject) => {
    const itemsToSave = [];
    each(items, (item) => {
      const collection = findCollectionByUid(collections, item.collectionUid);
      if (collection) {
        const itemToSave = transformRequestToSaveToFilesystem(item);
        const validatedItem = itemSchema.validateSync(itemToSave);
        if (validatedItem) {
          itemsToSave.push({
            item: validatedItem,
            pathname: item.pathname,
            format: collection.format
          });
        }
      }
    });

    const { ipcRenderer } = window;

    ipcRenderer
      .invoke('renderer:save-multiple-requests', itemsToSave)
      .then(() => {
        each(items, (item) => {
          dispatch(_saveRequest({ itemUid: item.uid, collectionUid: item.collectionUid }));
        });
      })
      .then(resolve)
      .catch((err) => {
        toast.error(i18n.t('REDUX_STORE.FAILED_TO_SAVE_REQUESTS'));
        reject(err);
      });
  });
};

export const saveCollectionVersion = (collectionUid, version) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);

  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const updatedVersion = typeof version === 'string' ? version.trim() : '';

    const routejayConfigToSave = { ...(collection.routejayConfig || {}) };
    if (updatedVersion) {
      routejayConfigToSave.version = updatedVersion;
    } else {
      delete routejayConfigToSave.version;
    }

    const { ipcRenderer } = window;

    ipcRenderer
      .invoke('renderer:update-routejay-config', routejayConfigToSave, collection.pathname, collection.root)
      .then(() => {
        dispatch(_updateCollectionVersion({ collectionUid, version: updatedVersion }));
        toast.success(i18n.t('REDUX_STORE.COLLECTION_VERSION_UPDATED'));
      })
      .then(resolve)
      .catch((err) => {
        toast.error(i18n.t('REDUX_STORE.FAILED_TO_UPDATE_COLLECTION_VERSION'));
        reject(err);
      });
  });
};

export const saveFolderRoot = (collectionUid, folderUid, silent = false) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  const folder = findItemInCollection(collection, folderUid);

  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    if (!folder) {
      return reject(new Error(i18n.t('ERRORS.FOLDER_NOT_FOUND')));
    }

    const { ipcRenderer } = window;

    // Use draft if it exists, otherwise use root
    const folderRootToSave = transformFolderRootToSave(folder);

    const folderData = {
      name: folder.name,
      folderPathname: folder.pathname,
      collectionPathname: collection.pathname,
      root: folderRootToSave
    };

    ipcRenderer
      .invoke('renderer:save-folder-root', folderData)
      .then(() => {
        if (!silent) {
          toast.success(i18n.t('REDUX_STORE.FOLDER_SETTINGS_SAVED_SUCCESSFULLY'));
        }
        // If there was a draft, save it to root and clear the draft
        if (folder.draft) {
          dispatch(saveFolderDraft({ collectionUid, folderUid }));
        }
      })
      .then(resolve)
      .catch((err) => {
        toast.error(i18n.t('REDUX_STORE.FAILED_TO_SAVE_FOLDER_SETTINGS'));
        reject(err);
      });
  });
};

export const saveMultipleCollections = (collectionDrafts) => async (dispatch, getState) => {
  const { collections } = getState().collections;
  const { ipcRenderer } = window;

  try {
    await Promise.all(
      collectionDrafts.map(async ({ collectionUid }) => {
        const collection = findCollectionByUid(collections, collectionUid);
        if (!collection) return;

        const collectionRootToSave = transformCollectionRootToSave(collection);
        const routejayConfigToSave = collection.draft?.routejayConfig;

        // In yml both calls rewrite the single opencollection.yml (root + config), unlike bru where they
        // write collection.bru and bruno.json. Pass the same draft-aware data to both and await sequentially.
        await ipcRenderer.invoke(
          'renderer:save-collection-root',
          collection.pathname,
          collectionRootToSave,
          routejayConfigToSave || collection.routejayConfig
        );

        if (routejayConfigToSave) {
          await ipcRenderer.invoke(
            'renderer:update-routejay-config',
            routejayConfigToSave,
            collection.pathname,
            collectionRootToSave
          );
        }

        dispatch(saveCollectionDraft({ collectionUid }));
      })
    );
  } catch (err) {
    toast.error(i18n.t('REDUX_STORE.FAILED_TO_SAVE_COLLECTION_SETTINGS'));
    throw err;
  }
};

export const saveMultipleFolders = (folderDrafts) => (dispatch, getState) => {
  const state = getState();
  const { collections } = state.collections;

  return new Promise((resolve, reject) => {
    const savePromises = [];

    each(folderDrafts, (folderDraft) => {
      const collection = findCollectionByUid(collections, folderDraft.collectionUid);
      const folder = collection ? findItemInCollection(collection, folderDraft.folderUid) : null;

      if (collection && folder) {
        const folderRootToSave = transformFolderRootToSave(folder);
        const folderData = {
          name: folder.name,
          folderPathname: folder.pathname,
          collectionPathname: collection.pathname,
          root: folderRootToSave
        };

        const { ipcRenderer } = window;
        const savePromise = ipcRenderer
          .invoke('renderer:save-folder-root', folderData)
          .then(() => {
            if (folder.draft) {
              dispatch(saveFolderDraft({ collectionUid: folderDraft.collectionUid, folderUid: folderDraft.folderUid }));
            }
          });

        savePromises.push(savePromise);
      }
    });

    Promise.all(savePromises)
      .then(resolve)
      .catch((err) => {
        toast.error(i18n.t('REDUX_STORE.FAILED_TO_SAVE_FOLDER_SETTINGS'));
        reject(err);
      });
  });
};

export const sendCollectionOauth2Request = (collectionUid, itemUid) => (dispatch, getState) => {
  const state = getState();
  const { globalEnvironments, activeGlobalEnvironmentUid } = state.globalEnvironments;
  const collection = findCollectionByUid(state.collections.collections, collectionUid);

  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const collectionCopy = cloneForSending(collection);

    // add selected global env variables to the collection object
    const globalEnvironmentVariables = getGlobalEnvironmentVariables({
      globalEnvironments,
      activeGlobalEnvironmentUid
    });
    collectionCopy.globalEnvironmentVariables = globalEnvironmentVariables;

    const environment = resolveEnvironmentInheritance({
      environments: collectionCopy.environments,
      targetEnvironment: findEnvironmentInCollection(collectionCopy, collection.activeEnvironmentUid)
    });

    _sendCollectionOauth2Request(collectionCopy, environment, collectionCopy.runtimeVariables)
      .then((response) => {
        if (response?.data?.error) {
          toast.error(response?.data?.error);
        } else {
          toast.success(i18n.t('REDUX_STORE.REQUEST_MADE_SUCCESSFULLY'));
        }
        return response;
      })
      .then(resolve)
      .catch((err) => {
        toast.error(err.message);
      });
  });
};

export const wsConnectOnly = (item, collectionUid) => (dispatch, getState) => {
  const state = getState();
  const { globalEnvironments, activeGlobalEnvironmentUid } = state.globalEnvironments;
  const collection = findCollectionByUid(state.collections.collections, collectionUid);

  return new Promise(async (resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const collectionCopy = cloneForSending(collection);

    const itemCopy = cloneForSending(item);

    const requestUid = uuid();
    itemCopy.requestUid = requestUid;

    const globalEnvironmentVariables = getGlobalEnvironmentVariables({
      globalEnvironments,
      activeGlobalEnvironmentUid
    });
    collectionCopy.globalEnvironmentVariables = globalEnvironmentVariables;
    collectionCopy.globalEnvironmentUids = getGlobalEnvironmentUids({ globalEnvironments, activeGlobalEnvironmentUid });

    const environment = resolveEnvironmentInheritance({
      environments: collectionCopy.environments,
      targetEnvironment: findEnvironmentInCollection(collectionCopy, collectionCopy.activeEnvironmentUid)
    });

    // WS connect does not run user scripts — no baseline to clear.

    connectWS(itemCopy, collectionCopy, environment, collectionCopy.runtimeVariables, { connectOnly: true })
      .then(resolve)
      .catch((err) => {
        toast.error(err.message);
      });
  });
};

/**
 * Extract prompt variables from a request, collection, and environment variables.
 * Tries to respect the hierarchy of the variables and avoid unnecessary prompts as much as possible
 *
 * @param {*} item
 * @param {*} collection
 * @returns {Promise<Object>} A promise that resolves with the prompt variables or null if no prompt variables are found
 */
const extractPromptVariablesForRequest = async (item, collection) => {
  return new Promise(async (resolve, reject) => {
    // Ensure window contains promptForVariables function
    if (typeof window === 'undefined' || typeof window.promptForVariables !== 'function') {
      console.error('Failed to initialize prompt variables: window.promptForVariables is not available. '
        + 'This may indicate an initialization issue with the app environment.');
      return resolve(null);
    }

    const prompts = [];
    const request = item.draft?.request ?? item.request ?? {};
    const allVariables = getAllVariables(collection, item);
    const clientCertConfig = get(collection, 'routejayConfig.clientCertificates.certs', []);
    const requestTreePath = getTreePathFromCollectionToItem(collection, item);
    // Get active headers from collection, folders, and request by priority order
    const headers = mergeHeaders(collection, request, requestTreePath);
    // Get request auth or inherited auth
    const resolvedAuthRequest = resolveInheritedAuth(item, collection);

    for (const clientCert of clientCertConfig) {
      const domain = interpolateUrl({ url: clientCert?.domain, variables: allVariables });

      if (domain) {
        const hostRegex = '^(https:\\/\\/|grpc:\\/\\/|grpcs:\\/\\/)?' + domain.replaceAll('.', '\\.').replaceAll('*', '.*');
        const requestUrl = interpolateUrl({ url: request.url, variables: allVariables });
        if (requestUrl.match(hostRegex)) {
          prompts.push(...extractPromptVariables(clientCert));
        }
      }
    }

    // Attempt to extract unique prompt variables from anywhere in the request and environment variables.
    prompts.push(...extractPromptVariables(allVariables));
    prompts.push(...extractPromptVariables(request.body?.[request.body.mode]));
    prompts.push(...extractPromptVariables(headers));
    prompts.push(...extractPromptVariables(request.params));
    prompts.push(...extractPromptVariables(resolvedAuthRequest.auth));
    prompts.push(...extractPromptVariables(request.url));

    // Remove duplicates
    const uniquePrompts = Array.from(new Set(prompts));

    // If no prompt variables are found, return null
    if (!uniquePrompts?.length) {
      return resolve(null);
    }

    try {
      // Prompt user for values if any prompt variables are found
      const userValues = await window.promptForVariables(uniquePrompts);
      const promptVariables = {};
      // Populate runtimeVariables with user input for prompt variables
      for (const prompt of uniquePrompts) {
        promptVariables[`?${prompt}`] = userValues[prompt] ?? '';
      }

      return resolve(promptVariables);
    } catch (error) {
      return reject(error);
    }
  });
};

/**
 * Sends a request with the active environment and resolves with its answer without changing anything on screen:
 * no response, Timeline entry, test result or variable. Rejects with 'cancelled' when the user leaves a question
 * for a variable's value.
 */
export const sendRequestSilently = ({ item, collectionUid, cancelTokenUid }) => async (dispatch, getState) => {
  const { collections, globalEnvironments } = getState();
  const collection = findCollectionByUid(collections.collections, collectionUid);
  const collectionCopy = cloneForSending(collection);
  collectionCopy.globalEnvironmentVariables = getGlobalEnvironmentVariables(globalEnvironments);
  collectionCopy.globalEnvironmentUids = getGlobalEnvironmentUids(globalEnvironments);
  const itemCopy = cloneForSending(item);
  collectionCopy.promptVariables = await extractPromptVariablesForRequest(itemCopy, collectionCopy) ?? {};

  return callIpc('renderer:send-silently', {
    item: itemCopy,
    collection: collectionCopy,
    environment: resolveEnvironmentInheritance({
      environments: collectionCopy.environments,
      targetEnvironment: findEnvironmentInCollection(collectionCopy, collectionCopy.activeEnvironmentUid)
    }),
    runtimeVariables: collectionCopy.runtimeVariables,
    cancelTokenUid
  });
};

// A mark taken just before sending lets the main process read only what the server logged for this request.
// Without a log source for the collection there is no mark, and nothing more happens. Only HTTP and GraphQL
// sends from a request tab take one: gRPC, WebSocket, the runner and `routejay run` show no server lines.
const markServerLogs = (collectionPath, requestId) => {
  if (!collectionPath) return Promise.resolve(null);
  return callIpc('renderer:server-logs:mark', { collectionPath, requestId }).catch(() => null);
};

export const sendRequest = (item, collectionUid, { byAgent = false } = {}) => (dispatch, getState) => {
  const state = getState();
  const { globalEnvironments, activeGlobalEnvironmentUid } = state.globalEnvironments;
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  const itemUid = item?.uid;

  return new Promise(async (resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    if (item.response?.stream?.running && item.cancelTokenUid) {
      await dispatch(cancelRequest(item.cancelTokenUid, item, collection));
    }

    const collectionCopy = cloneForSending(collection);

    const itemCopy = cloneForSending(item);

    // add selected global env variables to the collection object
    const globalEnvironmentVariables = getGlobalEnvironmentVariables({
      globalEnvironments,
      activeGlobalEnvironmentUid
    });
    collectionCopy.globalEnvironmentVariables = globalEnvironmentVariables;
    collectionCopy.globalEnvironmentUids = getGlobalEnvironmentUids({ globalEnvironments, activeGlobalEnvironmentUid });

    const requestUid = uuid();
    itemCopy.requestUid = requestUid;
    itemCopy.sentByAgent = byAgent;

    try {
      const promptVariables = await extractPromptVariablesForRequest(itemCopy, collectionCopy);
      collectionCopy.promptVariables = promptVariables ?? {};
    } catch (error) {
      if (error === 'cancelled') {
        return resolve(); // Resolve without error if user cancels prompt
      }
      return reject(error);
    }

    dispatch(clearScriptVariableBaselines(collectionUid));

    await dispatch(
      initRunRequestEvent({
        requestUid,
        itemUid,
        collectionUid,
        // Only the requests the agent server can send again need one.
        sentFingerprint: ['http-request', 'graphql-request'].includes(item.type) ? sendFingerprint(collection, item, globalEnvironmentVariables) : null
      })
    );

    const environment = resolveEnvironmentInheritance({
      environments: collectionCopy.environments,
      targetEnvironment: findEnvironmentInCollection(collectionCopy, collectionCopy.activeEnvironmentUid)
    });
    const isGrpcRequest = itemCopy.type === 'grpc-request';
    const isWsRequest = itemCopy.type === 'ws-request';
    if (isGrpcRequest) {
      sendGrpcRequest(itemCopy, collectionCopy, environment, collectionCopy.runtimeVariables)
        .then(resolve)
        .catch((err) => {
          toast.error(err.message);
        });
    } else if (isWsRequest) {
      const wsMessages = itemCopy.draft?.request?.body?.ws || itemCopy.request?.body?.ws || [];
      const wsSelectedMessageIndex = Math.max(0, wsMessages.findIndex((msg) => msg.selected));
      sendWsRequest(itemCopy, collectionCopy, environment, collectionCopy.runtimeVariables, wsSelectedMessageIndex)
        .then(resolve)
        .catch((err) => {
          toast.error(err.message);
        });
    } else {
      const serverLogs = await markServerLogs(collection.pathname, requestUid);
      dispatch(serverLogsStarted({ collectionUid, itemUid, requestUid, collecting: Boolean(serverLogs) }));
      const requestIdSent = Boolean(serverLogs?.requestIdHeader) && addRequestIdHeader(collectionCopy, itemCopy, serverLogs.requestIdHeader, requestUid);
      const collectServerLogs = () => {
        if (!serverLogs) return;
        callIpc('renderer:server-logs:collect', { markId: serverLogs.markId, requestIdSent })
          .catch(() => ({ lines: [], error: 'collect-failed' }))
          .then((result) => dispatch(serverLogsCollected({ collectionUid, itemUid, requestUid, result })));
      };

      withCodeTrace({ collection, itemUid, requestUid, dispatch, getState }, () => sendNetworkRequest(itemCopy, collectionCopy, environment, collectionCopy.runtimeVariables))
        .finally(collectServerLogs)
        .then((response) => {
          const { requestSent, ...responseData } = response;
          // Ensure any timestamps in the response are converted to numbers
          const serializedResponse = {
            ...responseData,
            timeline: responseData.timeline?.map((entry) => ({
              ...entry,
              timestamp: entry.timestamp instanceof Date ? entry.timestamp.getTime() : entry.timestamp
            }))
          };

          return dispatch(
            responseReceived({
              itemUid,
              collectionUid,
              response: serializedResponse,
              requestSent
            })
          );
        })
        .then(resolve)
        .catch((err) => {
          const request = itemCopy.draft?.request || itemCopy.request;
          const requestSent = request ? { url: request.url, method: request.method } : undefined;

          if (err && err.message === 'Error invoking remote method \'send-http-request\': Error: Request cancelled') {
            dispatch(
              responseReceived({
                itemUid,
                collectionUid,
                response: null,
                requestSent
              })
            );
            return;
          }

          const errorResponse = {
            status: 'Error',
            isError: true,
            error: err.message ?? i18n.t('COMMON.SOMETHING_WENT_WRONG'),
            size: 0,
            duration: 0
          };

          dispatch(
            responseReceived({
              itemUid,
              collectionUid,
              response: errorResponse,
              requestSent
            })
          );
        });
    }
  });
};

export const cancelRequest = (cancelTokenUid, item, collection) => (dispatch) => {
  return cancelNetworkRequest(cancelTokenUid)
    .then(() => {
      dispatch(
        requestCancelled({
          itemUid: item.uid,
          collectionUid: collection.uid
        })
      );
    })
    .catch((err) => console.log(err));
};

export const cancelRunnerExecution = (cancelTokenUid) => (dispatch) => {
  cancelNetworkRequest(cancelTokenUid).catch((err) => console.log(err));
};

export const runCollectionFolder
  = (collectionUid, folderUid, recursive, delay, tags, selectedRequestUids, runData) => (dispatch, getState) => {
    const state = getState();
    const { globalEnvironments, activeGlobalEnvironmentUid } = state.globalEnvironments;
    const collection = findCollectionByUid(state.collections.collections, collectionUid);

    return new Promise((resolve, reject) => {
      if (!collection) {
        return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
      }

      const collectionCopy = cloneForSending(collection);

      // add selected global env variables to the collection object
      const globalEnvironmentVariables = getGlobalEnvironmentVariables({
        globalEnvironments,
        activeGlobalEnvironmentUid
      });
      collectionCopy.globalEnvironmentVariables = globalEnvironmentVariables;
      collectionCopy.globalEnvironmentUids = getGlobalEnvironmentUids({ globalEnvironments, activeGlobalEnvironmentUid });

      const folder = findItemInCollection(collectionCopy, folderUid);

      if (folderUid && !folder) {
        return reject(new Error(i18n.t('ERRORS.FOLDER_NOT_FOUND')));
      }

      const environment = resolveEnvironmentInheritance({
        environments: collectionCopy.environments,
        targetEnvironment: findEnvironmentInCollection(collectionCopy, collectionCopy.activeEnvironmentUid)
      });

      dispatch(
        resetRunResults({
          collectionUid: collection.uid
        })
      );

      const { ipcRenderer } = window;
      ipcRenderer
        .invoke(
          'renderer:run-collection-folder',
          folder,
          collectionCopy,
          environment,
          collectionCopy.runtimeVariables,
          recursive,
          delay,
          tags,
          selectedRequestUids,
          runData
        )
        .then((result) => {
          if (result?.error) toast.error(result.error);
          resolve(result);
        })
        .catch((err) => {
          toast.error(get(err, 'error.message') || i18n.t('REDUX_STORE.SOMETHING_WENT_WRONG'));
          reject(err);
        });
    });
  };

export const newFolder = (folderName, directoryName, collectionUid, itemUid) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  const parentItem = itemUid ? findItemInCollection(collection, itemUid) : collection;
  const items = filter(parentItem.items, (i) => isItemAFolder(i) || isItemARequest(i));

  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    // Resolve the parent directory: the collection root, or an existing folder.
    let parentPathname;
    if (itemUid) {
      const currentItem = findItemInCollection(collection, itemUid);
      if (!currentItem) {
        return reject(new Error(i18n.t('ERRORS.UNABLE_TO_FIND_PARENT_FOLDER')));
      }
      parentPathname = currentItem.pathname;
    } else {
      parentPathname = collection.pathname;
    }

    const fullName = path.join(parentPathname, directoryName);
    const folderData = {
      meta: {
        name: folderName,
        seq: (items?.length ?? 0) + 1
      },
      request: {
        auth: {
          mode: 'inherit'
        }
      }
    };

    const { ipcRenderer } = window;
    ipcRenderer
      .invoke('renderer:new-folder', { pathname: fullName, folderData, format: collection.format })
      .then(resolve)
      .catch((error) => {
        toast.error(i18n.t('REDUX_STORE.FAILED_TO_CREATE_A_NEW_FOLDER'));
        reject(error);
      });
  });
};

export const renameItem
  = ({ newName, newFilename, itemUid, collectionUid }) =>
    (dispatch, getState) => {
      const state = getState();
      const collection = findCollectionByUid(state.collections.collections, collectionUid);

      return new Promise((resolve, reject) => {
        if (!collection) {
          return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
        }

        const collectionCopy = cloneDeep(collection);
        const item = findItemInCollection(collectionCopy, itemUid);
        if (!item) {
          return reject(new Error(i18n.t('ERRORS.UNABLE_TO_LOCATE_ITEM')));
        }

        const { ipcRenderer } = window;

        const renameName = async () => {
          return ipcRenderer.invoke('renderer:rename-item-name', { itemPath: item.pathname, newName, collectionPathname: collection.pathname }).catch((err) => {
            toast.error(i18n.t('REDUX_STORE.FAILED_TO_RENAME_THE_ITEM_NAME'));
            console.error(err);
            throw new Error(i18n.t('ERRORS.FAILED_TO_RENAME_THE_ITEM_NAME'));
          });
        };

        const renameFile = async () => {
          const dirname = path.dirname(item.pathname);
          let newPath = '';
          if (item.type === 'folder') {
            newPath = path.join(dirname, trim(newFilename));
          } else {
            const filename = resolveRequestFilename(newFilename, collection.format);
            newPath = path.join(dirname, filename);
          }

          return ipcRenderer
            .invoke('renderer:rename-item-filename', { oldPath: item.pathname, newPath, newName, newFilename, collectionPathname: collection.pathname })
            .catch((err) => {
              console.error(err);
              // These say what the user can do about it: close the other program, or where their files are
              const isExplained = isIpcErrorOfKind(err, 'PathInUse') || isIpcErrorOfKind(err, 'PathNotRestored');
              throw new Error(isExplained ? formatIpcError(err) : i18n.t('ERRORS.FAILED_TO_RENAME_THE_ITEM'));
            });
        };

        let renameOperation = null;
        if (newName) renameOperation = renameName;
        if (newFilename) renameOperation = renameFile;

        if (!renameOperation) {
          resolve();
        }

        renameOperation()
          .then(() => {
            resolve();
          })
          .catch((err) => reject(err));
      });
    };

export const cloneItem = (newName, newFilename, itemUid, collectionUid) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);

  return new Promise((resolve, reject) => {
    if (!collection) {
      throw new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND'));
    }
    const collectionCopy = cloneDeep(collection);
    const item = findItemInCollection(collectionCopy, itemUid);
    if (!item) {
      throw new Error(i18n.t('ERRORS.UNABLE_TO_LOCATE_ITEM'));
    }

    if (isItemAFolder(item)) {
      const parentFolder = findParentItemInCollection(collection, item.uid) || collection;

      // Filename uniqueness is resolved silently by electron; no pre-check.
      set(item, 'name', newName);
      set(item, 'filename', newFilename);
      set(item, 'root.meta.name', newName);
      set(item, 'root.meta.seq', parentFolder?.items?.length + 1);

      const collectionPath = path.join(parentFolder.pathname, newFilename);

      const { ipcRenderer } = window;
      ipcRenderer.invoke('renderer:clone-folder', item, collectionPath, collection.pathname).then(resolve).catch(reject);
      return;
    }

    const parentItem = findParentItemInCollection(collectionCopy, itemUid);
    const filename = resolveRequestFilename(newFilename, collection.format);
    const itemToSave = refreshUidsInItem(transformRequestToSaveToFilesystem(item));
    set(itemToSave, 'name', trim(newName));
    set(itemToSave, 'filename', trim(filename));
    // Filename uniqueness is resolved silently by electron; no pre-check.
    // The OPEN_REQUEST task uses the path electron actually created.
    if (!parentItem) {
      const fullPathname = path.join(collection.pathname, filename);
      const { ipcRenderer } = window;
      const requestItems = filter(collection.items, (i) => i.type !== 'folder');
      itemToSave.seq = requestItems ? requestItems.length + 1 : 1;

      itemSchema
        .validate(itemToSave)
        .then((validatedItem) => ipcRenderer.invoke('renderer:new-request', fullPathname, validatedItem))
        .then((result) => {
          dispatch(
            insertTaskIntoQueue({
              uid: uuid(),
              type: 'OPEN_REQUEST',
              collectionUid,
              itemPathname: result?.pathname || fullPathname
            })
          );
          resolve();
        })
        .catch(reject);
    } else {
      const dirname = path.dirname(item.pathname);
      const fullName = path.join(dirname, filename);
      const { ipcRenderer } = window;
      const requestItems = filter(parentItem.items, (i) => i.type !== 'folder');
      itemToSave.seq = requestItems ? requestItems.length + 1 : 1;

      itemSchema
        .validate(itemToSave)
        .then((validatedItem) => ipcRenderer.invoke('renderer:new-request', fullName, validatedItem))
        .then((result) => {
          dispatch(
            insertTaskIntoQueue({
              uid: uuid(),
              type: 'OPEN_REQUEST',
              collectionUid,
              itemPathname: result?.pathname || fullName
            })
          );
          resolve();
        })
        .catch(reject);
    }
  });
};

export const pasteItem = (targetCollectionUid, targetItemUid = null) => (dispatch, getState) => {
  const state = getState();

  const clipboardResult = routejayClipboard.read();

  if (!clipboardResult.hasData) {
    return Promise.reject(new Error(i18n.t('ERRORS.NO_ITEM_IN_CLIPBOARD')));
  }

  const targetCollection = findCollectionByUid(state.collections.collections, targetCollectionUid);

  if (!targetCollection) {
    return Promise.reject(new Error(i18n.t('ERRORS.TARGET_COLLECTION_NOT_FOUND')));
  }

  return new Promise(async (resolve, reject) => {
    try {
      for (const clipboardItem of clipboardResult.items) {
        const copiedItem = cloneDeep(clipboardItem);

        const targetCollectionCopy = cloneDeep(targetCollection);
        let targetItem = null;
        let targetParentPathname = targetCollection.pathname;

        // If targetItemUid is provided, we're pasting into a folder
        if (targetItemUid) {
          targetItem = findItemInCollection(targetCollectionCopy, targetItemUid);
          if (!targetItem) {
            return reject(new Error(i18n.t('ERRORS.TARGET_FOLDER_NOT_FOUND')));
          }
          if (!isItemAFolder(targetItem)) {
            return reject(new Error(i18n.t('ERRORS.TARGET_MUST_BE_A_FOLDER_OR_COLLECTION')));
          }
          targetParentPathname = targetItem.pathname;
        }

        const existingItems = targetItem ? targetItem.items : targetCollection.items;

        // Handle folder pasting
        if (isItemAFolder(copiedItem)) {
          // Display name takes the next free copy slot in the destination; electron resolves the
          // filesystem name uniqueness silently.
          const newName = nextCopyName(copiedItem.name, map(existingItems, (i) => i.name));
          const newFilename = sanitizeName(newName);

          set(copiedItem, 'name', newName);
          set(copiedItem, 'filename', newFilename);
          set(copiedItem, 'root.meta.name', newName);
          set(copiedItem, 'root.meta.seq', (existingItems?.length ?? 0) + 1);

          const fullPathname = path.join(targetParentPathname, newFilename);
          const { ipcRenderer } = window;

          await ipcRenderer.invoke('renderer:clone-folder', copiedItem, fullPathname, targetCollection.pathname);
        } else {
          // Handle request pasting — display name takes the next free copy slot in the destination;
          // electron resolves the filename uniqueness and returns the path actually used.
          const newName = nextCopyName(copiedItem.name, map(existingItems, (i) => i.name));
          const newFilename = sanitizeName(newName);

          const filename = resolveRequestFilename(newFilename, targetCollection.format);
          const itemToSave = refreshUidsInItem(transformRequestToSaveToFilesystem(copiedItem));
          set(itemToSave, 'name', trim(newName));
          set(itemToSave, 'filename', trim(filename));

          const fullPathname = path.join(targetParentPathname, filename);
          const { ipcRenderer } = window;
          const requestItems = filter(existingItems, (i) => i.type !== 'folder');
          itemToSave.seq = requestItems ? requestItems.length + 1 : 1;

          const validatedItem = await itemSchema.validate(itemToSave);
          const result = await ipcRenderer.invoke('renderer:new-request', fullPathname, validatedItem, targetCollection.format);

          dispatch(insertTaskIntoQueue({
            uid: uuid(),
            type: 'OPEN_REQUEST',
            collectionUid: targetCollectionUid,
            itemPathname: result?.pathname || fullPathname
          }));
        }
      }

      resolve();
    } catch (error) {
      reject(error);
    }
  });
};

export const deleteItem = (itemUid, collectionUid) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);

  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const item = findItemInCollection(collection, itemUid);
    if (item) {
      const parentDirectoryItem = findParentItemInCollection(collection, itemUid) || collection;
      const { ipcRenderer } = window;

      ipcRenderer
        .invoke('renderer:delete-item', item.pathname, item.type, collection.pathname)
        .then(async () => {
          // Reorder items in parent directory after deletion
          if (parentDirectoryItem.items) {
            const requestAndFolderTypes = [...REQUEST_TYPES, 'folder'];
            const directoryItemsWithOnlyRequestAndFolders = parentDirectoryItem.items.filter((i) => requestAndFolderTypes.includes(i.type));
            const directoryItemsWithoutDeletedItem = directoryItemsWithOnlyRequestAndFolders.filter((i) => i.uid !== itemUid);
            const reorderedSourceItems = getReorderedItemsInSourceDirectory({
              items: directoryItemsWithoutDeletedItem
            });
            if (reorderedSourceItems?.length) {
              await dispatch(updateItemsSequences({ itemsToResequence: reorderedSourceItems, collectionUid }));
            }
          }
          resolve();
        })
        .catch((error) => reject(error));
    } else {
      return reject(new Error(i18n.t('ERRORS.UNABLE_TO_LOCATE_ITEM')));
    }
  });
};

export const sortCollections = (payload) => (dispatch) => {
  dispatch(_sortCollections(payload));
};

export const moveItem
  = ({ targetDirname, sourcePathname }) =>
    (dispatch, getState) => {
      return new Promise((resolve, reject) => {
        const { ipcRenderer } = window;

        ipcRenderer.invoke('renderer:move-item', { targetDirname, sourcePathname }).then(resolve).catch(reject);
      });
    };

export const handleMultipleCollectionItemsDrop
  = ({ targetItem, draggedItems, dropType, collectionUid }) =>
    (dispatch, getState) => {
      const state = getState();
      const collection = findCollectionByUid(state.collections.collections, collectionUid);
      const { uid: targetItemUid, pathname: targetItemPathname } = targetItem;

      // cache of directories by uid -> items array
      const directoryCache = new Map();
      const getDirectoryItems = (dir) => {
        if (!directoryCache.has(dir.uid)) {
          directoryCache.set(dir.uid, cloneDeep(dir.items));
        }
        return directoryCache.get(dir.uid);
      };

      const isDropInside = dropType === 'inside';
      const targetDir = isDropInside ? targetItem : (findParentItemInCollection(collection, targetItemUid) || collection);
      if (!directoryCache.has(targetDir.uid)) {
        directoryCache.set(targetDir.uid, cloneDeep(targetDir.items || []));
      }

      let currentTargetItemUid = targetItemUid;

      const itemsToResequenceMap = new Map();
      const trackResequence = (collUid, changedItems) => {
        if (!itemsToResequenceMap.has(collUid)) {
          itemsToResequenceMap.set(collUid, new Map());
        }
        const collMap = itemsToResequenceMap.get(collUid);
        changedItems.forEach((item) => collMap.set(item.uid, item));
      };

      return new Promise(async (resolve, reject) => {
        try {
          const { ipcRenderer } = window;
          const uidsToClose = [];

          // Moves the dragged item to a different directory (cross-folder or cross-collection),
          // then updates sequences in both the source and (if dropping above/below) target directory.
          const handleMoveToNewLocation = async ({
            draggedItem,
            draggedItemUid,
            draggedItemPathname,
            draggedItemDirectory,
            newPathname,
            sourceCollectionUid,
            sourceFormat,
            targetFormat,
            isCrossFormatMove,
            currentSourceItems,
            currentTargetItems
          }) => {
            const newDirname = path.dirname(newPathname);
            let finalNewPathname = newPathname;

            if (isCrossFormatMove && isItemARequest(draggedItem)) {
              const result = await ipcRenderer.invoke('renderer:move-item-cross-format', {
                targetDirname: newDirname,
                sourcePathname: draggedItemPathname,
                sourceFormat,
                targetFormat
              });
              finalNewPathname = result.newPathname;
            } else {
              const result = await dispatch(moveItem({
                targetDirname: newDirname,
                sourcePathname: draggedItemPathname
              }));
              // Reconcile to the path electron actually used (it may have suffixed
              // the name to resolve a collision), so the optimistic node is correct.
              if (result?.newPathname) {
                finalNewPathname = result.newPathname;
              }
            }

            // Update sequences in the source directory
            if (currentSourceItems?.length) {
              // reorder items in the source directory
              const currentSourceItemsWithoutDraggedItem = currentSourceItems.filter((i) => i.uid !== draggedItemUid);
              const reorderedSourceItems = getReorderedItemsInSourceDirectory({
                items: currentSourceItemsWithoutDraggedItem
              });

              directoryCache.set(draggedItemDirectory.uid, currentSourceItemsWithoutDraggedItem);

              if (reorderedSourceItems?.length) {
                trackResequence(sourceCollectionUid || collectionUid, reorderedSourceItems);
              }
            }

            // Update sequences in the target directory (if dropping above/below)
            if (dropType === 'above' || dropType === 'below') {
              const targetItemSequence = currentTargetItems.find((i) => i.uid === currentTargetItemUid)?.seq;
              const draggedItemWithNewPathAndSequence = {
                ...draggedItem,
                pathname: finalNewPathname,
                seq: targetItemSequence
              };
              const newTargetItems = [...currentTargetItems, draggedItemWithNewPathAndSequence];
              const reorderedTargetItems = getReorderedItemsInTargetDirectory({
                items: newTargetItems,
                targetItemUid: currentTargetItemUid,
                draggedItemUid,
                dropType
              });

              reorderedTargetItems?.forEach((reordered) => {
                const item = newTargetItems.find((i) => i.uid === reordered.uid);
                if (item) item.seq = reordered.seq;
              });
              directoryCache.set(targetDir.uid, newTargetItems);

              if (reorderedTargetItems?.length) {
                trackResequence(collectionUid, reorderedTargetItems);
              }
            }
          };

          // Reorders the dragged item within the directory it already lives in.
          const handleReorderInSameLocation = ({ draggedItemUid, currentTargetItems }) => {
            // Re-sort currentTargetItems by strict sequence so getReorderedItemsInTargetDirectory evaluates the true relative order
            const sortedTargetItems = [...currentTargetItems].sort((a, b) => a.seq - b.seq);
            const reorderedItems = getReorderedItemsInTargetDirectory({
              items: sortedTargetItems,
              targetItemUid: currentTargetItemUid,
              draggedItemUid,
              dropType
            });

            reorderedItems?.forEach((reordered) => {
              const item = currentTargetItems.find((i) => i.uid === reordered.uid);
              if (item) item.seq = reordered.seq;
            });

            directoryCache.set(targetDir.uid, currentTargetItems);

            if (reorderedItems?.length) {
              trackResequence(collectionUid, reorderedItems);
            }
          };

          for (const draggedItem of draggedItems) {
            const sourceCollectionUid = draggedItem.sourceCollectionUid;
            const isCrossCollectionMove = sourceCollectionUid && collectionUid !== sourceCollectionUid;
            const sourceCollection = isCrossCollectionMove ? findCollectionByUid(state.collections.collections, sourceCollectionUid) : collection;
            const sourceFormat = sourceCollection?.format || 'bru';
            const targetFormat = collection?.format || 'bru';
            const isCrossFormatMove = isCrossCollectionMove && sourceFormat !== targetFormat;

            const { uid: draggedItemUid, pathname: draggedItemPathname } = draggedItem;

            // Remove the dragged item from any pending resequences (from previous iterations)
            // so we don't accidentally write to its old pathname and recreate it.
            for (const collMap of itemsToResequenceMap.values()) {
              collMap.delete(draggedItemUid);
            }

            const newPathname = calculateDraggedItemNewPathname({
              draggedItem,
              targetItem,
              dropType,
              collectionPathname: collection.pathname
            });

            if (!newPathname) continue;
            if (isPathOrDescendant(targetItemPathname, draggedItemPathname)) continue;
            if (isCrossFormatMove && isItemAFolder(draggedItem)) {
              toast.error(i18n.t('REDUX_STORE.MOVING_FOLDERS_BETWEEN_COLLECTIONS_WITH_DIFFERENT'));
              continue;
            }

            const draggedItemDirectory = findParentItemInCollection(sourceCollection, draggedItemUid) || sourceCollection;
            const isTargetTheCollection = targetItemPathname === collection.pathname;
            const isDraggedItemAtRoot = draggedItemDirectory === sourceCollection;
            if (isTargetTheCollection && isDraggedItemAtRoot && !isCrossCollectionMove) {
              continue;
            }

            const currentSourceItems = getDirectoryItems(draggedItemDirectory);
            const currentTargetItems = directoryCache.get(targetDir.uid) || [];

            if (newPathname !== draggedItemPathname) {
              await handleMoveToNewLocation({
                draggedItem,
                draggedItemUid,
                draggedItemPathname,
                draggedItemDirectory,
                newPathname,
                sourceCollectionUid,
                sourceFormat,
                targetFormat,
                isCrossFormatMove,
                currentSourceItems,
                currentTargetItems
              });
            } else {
              handleReorderInSameLocation({ draggedItemUid, currentTargetItems });
            }

            if (dropType === 'below') {
              currentTargetItemUid = draggedItemUid;
            }

            if (isCrossCollectionMove) {
              uidsToClose.push(draggedItemUid);
            }
          }

          for (const [collUid, collMap] of itemsToResequenceMap.entries()) {
            const itemsToResequence = Array.from(collMap.values());
            if (itemsToResequence.length > 0) {
              await dispatch(updateItemsSequences({ itemsToResequence, collectionUid: collUid }));
            }
          }

          if (uidsToClose.length > 0) {
            dispatch(closeTabs({ tabUids: uidsToClose }));
          }

          resolve();
        } catch (error) {
          console.error(error);
          toast.error(formatIpcError(error));
          reject(error);
        }
      });
    };

export const updateItemsSequences
  = ({ itemsToResequence, collectionUid }) =>
    (dispatch, getState) => {
      return new Promise((resolve, reject) => {
        const state = getState();
        const collection = findCollectionByUid(state.collections.collections, collectionUid);

        if (!collection) {
          return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
        }

        const { ipcRenderer } = window;

        ipcRenderer.invoke('renderer:resequence-items', itemsToResequence, collection.pathname).then(resolve).catch(reject);
      });
    };

const parseParamsFromUrl = (requestUrl) => {
  const parts = splitOnFirst(requestUrl, '?');
  const queryParams = parseQueryParams(parts[1]);
  each(queryParams, (urlParam) => {
    urlParam.enabled = true;
    urlParam.type = 'query';
  });

  const pathParams = parsePathParams(requestUrl);
  each(pathParams, (pathParam) => {
    pathParam.enabled = true;
    pathParam.type = 'path';
  });

  return [...queryParams, ...pathParams];
};

export const newHttpRequest = (options) => (dispatch, getState) => {
  const {
    requestName,
    filename,
    requestType,
    requestUrl,
    requestMethod,
    collectionUid,
    itemUid,
    headers,
    params,
    body,
    auth,
    settings,
    requestPaneTab,
    isTransient = false,
    autoSend = false
  } = options;

  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    // Get temp directory if isTransient is true
    const tempDirectory = isTransient ? state.collections.tempDirectories?.[collectionUid] : null;

    // callers that already hold a full params list (e.g. "try" on a response example)
    // pass it explicitly so path param values are not lost to url parsing
    const parsedUrlParams = parseParamsFromUrl(requestUrl);
    const requestParams = params ?? parsedUrlParams;

    const item = {
      uid: uuid(),
      type: requestType,
      name: requestName,
      filename,
      isTransient: isTransient,
      request: {
        method: requestMethod,
        url: requestUrl,
        headers: headers ?? [],
        params: requestParams,
        body: body ?? {
          mode: 'none',
          json: null,
          text: null,
          xml: null,
          sparql: null,
          multipartForm: [],
          formUrlEncoded: [],
          file: []
        },
        vars: {
          req: [],
          res: []
        },
        assertions: [],
        auth: auth ?? {
          mode: 'inherit'
        }
      },
      settings: settings ?? cloneDeep(DEFAULT_HTTP_ITEM_SETTINGS)
    };

    // itemUid is null when we are creating a new request at the root level
    // For transient requests, itemUid is always null
    const resolvedFilename = resolveRequestFilename(filename, collection.format);

    if (isTransient) {
      // Transient requests are always created in temp directory
      const items = filter(collection.items, (i) => isItemAFolder(i) || isItemARequest(i));
      item.seq = items.length + 1;

      const fullName = path.join(tempDirectory, resolvedFilename);
      const { ipcRenderer } = window;

      ipcRenderer
        .invoke('renderer:new-request', fullName, item)
        .then((result) => {
          // task middleware will track this and open the new request in a new tab once request is created
          dispatch(
            insertTaskIntoQueue({
              uid: uuid(),
              type: 'OPEN_REQUEST',
              collectionUid,
              itemPathname: result?.pathname || fullName,
              preview: false,
              ...(autoSend ? { autoSend: true } : {}),
              ...(requestPaneTab ? { requestPaneTab } : {})
            })
          );
          resolve();
        })
        .catch(reject);
    } else if (!itemUid) {
      // Regular request at root level
      const items = filter(collection.items, (i) => isItemAFolder(i) || isItemARequest(i));
      item.seq = items.length + 1;

      const fullName = path.join(collection.pathname, resolvedFilename);
      const { ipcRenderer } = window;

      ipcRenderer
        .invoke('renderer:new-request', fullName, item)
        .then((result) => {
          // task middleware will track this and open the new request in a new tab once request is created
          dispatch(
            insertTaskIntoQueue({
              uid: uuid(),
              type: 'OPEN_REQUEST',
              collectionUid,
              itemPathname: result?.pathname || fullName,
              ...(requestPaneTab ? { requestPaneTab } : {})
            })
          );
          resolve();
        })
        .catch(reject);
    } else {
      const currentItem = findItemInCollection(collection, itemUid);
      if (currentItem) {
        const items = filter(currentItem.items, (i) => isItemAFolder(i) || isItemARequest(i));
        item.seq = items.length + 1;
        const fullName = path.join(currentItem.pathname, resolvedFilename);
        const { ipcRenderer } = window;
        ipcRenderer
          .invoke('renderer:new-request', fullName, item)
          .then((result) => {
            // task middleware will track this and open the new request in a new tab once request is created
            dispatch(
              insertTaskIntoQueue({
                uid: uuid(),
                type: 'OPEN_REQUEST',
                collectionUid,
                itemPathname: result?.pathname || fullName,
                ...(requestPaneTab ? { requestPaneTab } : {})
              })
            );
            resolve();
          })
          .catch(reject);
      }
    }
  });
};

export const newGrpcRequest = (params) => (dispatch, getState) => {
  const { requestName, filename, requestUrl, collectionUid, body, auth, headers, itemUid, isTransient = false } = params;

  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    // Get temp directory if isTransient is true
    const tempDirectory = isTransient ? state.collections.tempDirectories?.[collectionUid] : null;

    // do we need to handle query, path params for grpc requests?
    // skipping for now

    const item = {
      uid: uuid(),
      name: requestName,
      filename,
      type: 'grpc-request',
      isTransient: isTransient,
      headers: headers ?? [],
      request: {
        url: requestUrl,
        body: body ?? {
          mode: 'grpc',
          grpc: [
            {
              name: 'message 1',
              content: '{}'
            }
          ]
        },
        auth: auth ?? {
          mode: 'inherit'
        },
        vars: {
          req: [],
          res: []
        },
        script: {
          beforeCallStart: null,
          beforeMessageSend: null,
          afterMessageReceive: null,
          afterCallEnd: null
        },
        assertions: [],
        tests: null
      }
    };

    // itemUid is null when we are creating a new request at the root level
    // For transient requests, itemUid is always null
    const resolvedFilename = resolveRequestFilename(filename, collection.format);

    if (isTransient) {
      // Transient requests are always created in temp directory
      const items = filter(collection.items, (i) => isItemAFolder(i) || isItemARequest(i));
      item.seq = items.length + 1;
      const fullName = path.join(tempDirectory, resolvedFilename);
      const { ipcRenderer } = window;
      ipcRenderer
        .invoke('renderer:new-request', fullName, item)
        .then((result) => {
          // task middleware will track this and open the new request in a new tab once request is created
          dispatch(
            insertTaskIntoQueue({
              uid: uuid(),
              type: 'OPEN_REQUEST',
              collectionUid,
              itemPathname: result?.pathname || fullName,
              preview: false
            })
          );
          resolve();
        })
        .catch(reject);
    } else {
      // Regular request (can be at root or in a folder)
      const parentItem = itemUid ? findItemInCollection(collection, itemUid) : collection;

      if (!parentItem) {
        return reject(new Error(i18n.t('ERRORS.PARENT_ITEM_NOT_FOUND')));
      }

      const items = filter(parentItem.items, (i) => isItemAFolder(i) || isItemARequest(i));
      item.seq = items.length + 1;
      const fullName = path.join(parentItem.pathname, resolvedFilename);
      const { ipcRenderer } = window;
      ipcRenderer
        .invoke('renderer:new-request', fullName, item)
        .then((result) => {
          // task middleware will track this and open the new request in a new tab once request is created
          dispatch(
            insertTaskIntoQueue({
              uid: uuid(),
              type: 'OPEN_REQUEST',
              collectionUid,
              itemPathname: result?.pathname || fullName
            })
          );
          resolve();
        })
        .catch(reject);
    }
  });
};

export const newWsRequest = (params) => (dispatch, getState) => {
  const { requestName, requestMethod, filename, requestUrl, collectionUid, body, auth, headers, itemUid, isTransient = false } = params;

  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    // Get temp directory if isTransient is true
    const tempDirectory = isTransient ? state.collections.tempDirectories?.[collectionUid] : null;

    const item = {
      uid: uuid(),
      name: requestName,
      filename,
      type: 'ws-request',
      isTransient: isTransient,
      headers: headers ?? [],
      request: {
        url: requestUrl,
        method: requestMethod,
        params: [],
        body: body ?? {
          mode: 'ws',
          ws: [
            {
              uid: uuid(),
              name: 'message 1',
              type: 'json',
              content: ''
            }
          ]
        },
        auth: auth ?? {
          mode: 'inherit'
        },
        vars: {
          req: [],
          res: []
        },
        script: {
          req: null,
          res: null
        },
        assertions: [],
        tests: null
      }
    };

    // itemUid is null when we are creating a new request at the root level
    // For transient requests, itemUid is always null
    const resolvedFilename = resolveRequestFilename(filename, collection.format);

    if (isTransient) {
      // Transient requests are always created in temp directory
      const items = filter(collection.items, (i) => isItemAFolder(i) || isItemARequest(i));
      item.seq = items.length + 1;
      const fullName = path.join(tempDirectory, resolvedFilename);
      const { ipcRenderer } = window;
      ipcRenderer
        .invoke('renderer:new-request', fullName, item)
        .then((result) => {
          // task middleware will track this and open the new request in a new tab once request is created
          dispatch(
            insertTaskIntoQueue({
              uid: uuid(),
              type: 'OPEN_REQUEST',
              collectionUid,
              itemPathname: result?.pathname || fullName,
              preview: false
            })
          );
          resolve();
        })
        .catch(reject);
    } else {
      // Regular request (can be at root or in a folder)
      const parentItem = itemUid ? findItemInCollection(collection, itemUid) : collection;

      if (!parentItem) {
        return reject(new Error(i18n.t('ERRORS.PARENT_ITEM_NOT_FOUND')));
      }

      const items = filter(parentItem.items, (i) => isItemAFolder(i) || isItemARequest(i));
      item.seq = items.length + 1;
      const fullName = path.join(parentItem.pathname, resolvedFilename);
      const { ipcRenderer } = window;
      ipcRenderer
        .invoke('renderer:new-request', fullName, item)
        .then((result) => {
          // task middleware will track this and open the new request in a new tab once request is created
          dispatch(
            insertTaskIntoQueue({
              uid: uuid(),
              type: 'OPEN_REQUEST',
              collectionUid,
              itemPathname: result?.pathname || fullName
            })
          );
          resolve();
        })
        .catch(reject);
    }
  });
};

/**
 * "Try" a saved response example: opens a transient request built from the example's
 * request (method, url, params, headers, body) in a focused tab and sends it immediately.
 */
export const tryResponseExample = ({ itemUid, collectionUid, exampleUid }) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  if (!collection) {
    return Promise.reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
  }

  const item = findItemInCollection(collection, itemUid);
  if (!item) {
    return Promise.reject(new Error(i18n.t('ERRORS.REQUEST_NOT_FOUND_2')));
  }

  const examples = item.draft ? get(item, 'draft.examples', []) : get(item, 'examples', []);
  const example = find(examples, (e) => e.uid === exampleUid);
  if (!example) {
    return Promise.reject(new Error(i18n.t('ERRORS.EXAMPLE_NOT_FOUND')));
  }

  const requestType = example.type || item.type;

  const exampleRequest = example.request || {};
  if (!exampleRequest.url) {
    return Promise.reject(new Error(i18n.t('ERRORS.THE_EXAMPLE_HAS_NO_REQUEST_URL_TO_TRY')));
  }

  const requestName = generateTransientRequestName(collection);
  const filename = sanitizeName(requestName);

  return dispatch(
    newHttpRequest({
      requestName,
      filename,
      requestType,
      requestUrl: exampleRequest.url,
      requestMethod: exampleRequest.method || item.request?.method || 'GET',
      collectionUid,
      itemUid: null,
      isTransient: true,
      autoSend: true,
      headers: exampleRequest.headers || [],
      params: exampleRequest.params || [],
      ...(exampleRequest.body ? { body: exampleRequest.body } : {})
    })
  );
};

/**
 * Opens a URL clicked inside a CodeMirror editor (see utils/codemirror/linkAware.js) as a new
 * transient request in the same collection. `requestType` is decided by the caller - either the
 * type of the request tab the link was clicked from, or the collection's presets when clicked
 * from collection/folder settings.
 */
export const openLinkedRequest = ({ url, collectionUid, requestType }) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  if (!collection || !url) {
    return Promise.reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
  }

  const requestName = generateTransientRequestName(collection);
  const filename = sanitizeName(requestName);

  if (requestType === 'grpc-request') {
    return dispatch(
      newGrpcRequest({ requestName, filename, requestUrl: url, collectionUid, itemUid: null, isTransient: true })
    );
  }

  if (requestType === 'ws-request') {
    return dispatch(
      newWsRequest({
        requestName,
        requestMethod: 'ws',
        filename,
        requestUrl: url,
        collectionUid,
        itemUid: null,
        isTransient: true
      })
    );
  }

  const isGraphqlRequest = requestType === 'graphql-request';
  const isPutObject = !isGraphqlRequest && isPutObjectPresignedUrl(url);

  return dispatch(
    newHttpRequest({
      requestName,
      filename,
      requestType, // 'http-request' | 'graphql-request'
      requestUrl: url,
      requestMethod: isGraphqlRequest ? 'POST' : (isPutObject ? 'PUT' : 'GET'),
      collectionUid,
      itemUid: null,
      isTransient: true,
      auth: { mode: 'none' },
      settings: { encodeUrl: false },
      ...(isGraphqlRequest ? { body: { mode: 'graphql', graphql: { query: '', variables: '' } } } : {}),
      ...(isPutObject ? { requestPaneTab: 'body' } : {})
    })
  );
};

const DEFAULT_APP_STARTER = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>App</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; padding: 1rem; }
    button { padding: 6px 10px; cursor: pointer; }
    pre { background: #f6f7f9; padding: 8px; border-radius: 4px; overflow: auto; }
    body.dark { color: #e0e0e0; }
    body.dark pre { background: #1f2123; }
  </style>
</head>
<body>
  <h2>Hello from a Routejay app</h2>
  <p>This app can list request in the collection.</p>
  <button id="refresh">List requests</button>
  <pre id="out">click "List requests"</pre>
  <script>
    const out = document.getElementById('out');
    document.getElementById('refresh').addEventListener('click', async () => {
      const requests = await bru.ctx.listRequests();
      out.textContent = requests.map(r => \`\${r.method || r.type}  \${r.name}\`).join('\\n') || '(no requests)';
    });
  </script>
</body>
</html>
`;

export const newApp = (params) => (dispatch, getState) => {
  const { appName, filename, collectionUid, itemUid } = params;

  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const item = {
      uid: uuid(),
      type: 'app',
      name: appName,
      filename,
      app: { code: '' },
      settings: {}
    };

    const resolvedFilename = resolveRequestFilename(filename, collection.format);

    const selectedItem = itemUid ? findItemInCollection(collection, itemUid) : null;
    let parent = collection;
    if (selectedItem) {
      parent = isItemAFolder(selectedItem)
        ? selectedItem
        : (findParentItemInCollection(collection, selectedItem.uid) || collection);
    }
    const parentPath = parent.pathname;
    const siblings = parent.items || [];

    const orderableSiblings = filter(
      siblings,
      (i) => isItemAFolder(i) || isItemARequest(i) || i.type === 'app'
    );
    item.seq = orderableSiblings.length + 1;

    const fullName = path.join(parentPath, resolvedFilename);
    const { ipcRenderer } = window;

    ipcRenderer
      .invoke('renderer:new-request', fullName, item)
      .then((result) => {
        dispatch(
          insertTaskIntoQueue({
            uid: uuid(),
            type: 'OPEN_REQUEST',
            collectionUid,
            // Use the path the handler actually wrote (it silently suffixes on a
            // filename collision), not the optimistic pre-suffix path.
            itemPathname: result?.pathname || fullName
          })
        );
        resolve();
      })
      .catch(reject);
  });
};

export const loadGrpcMethodsFromReflection = (item, collectionUid, url) => async (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  const { globalEnvironments, activeGlobalEnvironmentUid } = state.globalEnvironments;

  return new Promise(async (resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const itemCopy = cloneDeep(item);
    const requestItem = itemCopy.draft ? itemCopy.draft : itemCopy;
    requestItem.request.url = url;
    const collectionCopy = cloneDeep(collection);
    const globalEnvironmentVariables = getGlobalEnvironmentVariables({
      globalEnvironments,
      activeGlobalEnvironmentUid
    });
    collectionCopy.globalEnvironmentVariables = globalEnvironmentVariables;
    const environment = resolveEnvironmentInheritance({
      environments: collectionCopy.environments,
      targetEnvironment: findEnvironmentInCollection(collectionCopy, collectionCopy.activeEnvironmentUid)
    });
    const runtimeVariables = collectionCopy.runtimeVariables;

    try {
      const promptVariables = await extractPromptVariablesForRequest(itemCopy, collectionCopy);
      if (promptVariables) {
        collectionCopy.promptVariables = promptVariables;
      }
    } catch (error) {
      if (error === 'cancelled') {
        return resolve(); // Resolve without error if user cancels prompt
      }
      return reject(error);
    }

    const { ipcRenderer } = window;
    ipcRenderer
      .invoke('grpc:load-methods-reflection', {
        request: requestItem,
        collection: collectionCopy,
        environment,
        runtimeVariables
      })
      .then(resolve)
      .catch(reject);
  });
};

export const generateGrpcurlCommand = (item, collectionUid) => async (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  const { globalEnvironments, activeGlobalEnvironmentUid } = state.globalEnvironments;

  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const itemCopy = cloneForSending(item);
    const collectionCopy = cloneForSending(collection);

    const globalEnvironmentVariables = getGlobalEnvironmentVariables({
      globalEnvironments,
      activeGlobalEnvironmentUid
    });
    collectionCopy.globalEnvironmentVariables = globalEnvironmentVariables;
    const environment = resolveEnvironmentInheritance({
      environments: collectionCopy.environments,
      targetEnvironment: findEnvironmentInCollection(collectionCopy, collectionCopy.activeEnvironmentUid)
    });
    const runtimeVariables = collectionCopy.runtimeVariables;

    const { ipcRenderer } = window;
    ipcRenderer
      .invoke('grpc:generate-grpcurl', { request: itemCopy, collection: collectionCopy, environment, runtimeVariables })
      .then(resolve)
      .catch(reject);
  });
};

export const addEnvironment = (name, collectionUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const { ipcRenderer } = window;
    ipcRenderer
      .invoke('renderer:create-environment', collection.pathname, name)
      .then(
        dispatch(
          updateLastAction({
            collectionUid,
            lastAction: {
              type: 'ADD_ENVIRONMENT',
              payload: name
            }
          })
        )
      )
      .then(resolve)
      .catch(reject);
  });
};

export const importEnvironment = ({ name, variables, color, extends: inheritedEnvironmentName, collectionUid }) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const sanitizedName = sanitizeName(name);

    const { ipcRenderer } = window;
    ipcRenderer
      .invoke('renderer:create-environment', collection.pathname, sanitizedName, variables, color, inheritedEnvironmentName)
      .then(
        dispatch(
          updateLastAction({
            collectionUid,
            lastAction: {
              type: 'ADD_ENVIRONMENT',
              payload: sanitizedName
            }
          })
        )
      )
      .then(resolve)
      .catch(reject);
  });
};

// With `inherit`, the copy starts empty and extends the source environment instead of duplicating its variables.
export const copyEnvironment = (name, baseEnvUid, collectionUid, { inherit = false } = {}) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const baseEnv = findEnvironmentInCollection(collection, baseEnvUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
    }

    const sanitizedName = sanitizeName(name);

    const { ipcRenderer } = window;

    const variablesToCopy = inherit ? [] : baseEnv.variables || [];
    const inheritedEnvironmentName = inherit ? baseEnv.name : baseEnv.extends;

    ipcRenderer
      .invoke('renderer:create-environment', collection.pathname, sanitizedName, variablesToCopy, undefined, inheritedEnvironmentName)
      .then(
        dispatch(
          updateLastAction({
            collectionUid,
            lastAction: {
              type: 'ADD_ENVIRONMENT',
              payload: sanitizedName
            }
          })
        )
      )
      .then(resolve)
      .catch(reject);
  });
};

export const renameEnvironment = (newName, environmentUid, collectionUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const collectionCopy = cloneDeep(collection);
    const environment = findEnvironmentInCollection(collectionCopy, environmentUid);
    if (!environment) {
      return reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
    }

    const sanitizedName = sanitizeName(newName);
    const oldName = environment.name;
    environment.name = sanitizedName;

    const { ipcRenderer } = window;
    environmentSchema
      .validate(environment)
      .then(() => ipcRenderer.invoke('renderer:rename-environment', collection.pathname, oldName, sanitizedName))
      .then(resolve)
      .catch(reject);
  });
};

export const deleteEnvironment = (environmentUid, collectionUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const collectionCopy = cloneDeep(collection);

    const environment = findEnvironmentInCollection(collectionCopy, environmentUid);
    if (!environment) {
      return reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
    }

    const { ipcRenderer } = window;
    ipcRenderer
      .invoke('renderer:delete-environment', collection.pathname, environment.name)
      .then(resolve)
      .catch(reject);
  });
};

export const saveEnvironment = (variables, environmentUid, collectionUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const collectionCopy = cloneDeep(collection);
    const environment = findEnvironmentInCollection(collectionCopy, environmentUid);
    if (!environment) {
      return reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
    }

    // Guarded here rather than only in the editor panes, because cmd+S, autosave and the
    // save-all-drafts hotkey reach this thunk directly and `environmentSchema` accepts any name.
    const invalidNames = getInvalidVariableNames(variables);
    if (invalidNames.length > 0) {
      return reject(new EnvironmentValidationError(invalidVariableNamesError(invalidNames)));
    }

    if (writesCollidingSecrets(variables, environment.variables)) {
      return reject(new EnvironmentValidationError(duplicateSecretNamesError()));
    }

    environment.variables = variables;

    const { ipcRenderer } = window;

    environmentSchema
      .validate(environment)
      .then((validatedEnvironment) => ipcRenderer.invoke('renderer:save-environment', collection.pathname, validatedEnvironment))
      .then(() => {
        dispatch(_saveEnvironment({ variables, environmentUid, collectionUid }));
      })
      .then(resolve)
      .catch(reject);
  });
};

// Marks variables of a saved environment as secret, which moves their values out of the environment file and
// into the secret store. Refuses while the environment has unsaved edits, because saving over them would drop
// the user's changes or bring the old flag back.
export const markEnvironmentVariablesAsSecret = ({ collectionUid, environmentUid, names }) => (dispatch, getState) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  const environment = collection ? findEnvironmentInCollection(collection, environmentUid) : null;
  if (!environment) {
    return Promise.reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
  }
  if (collection.environmentsDraft?.environmentUid === environmentUid) {
    return Promise.reject(new Error(i18n.t('ERRORS.SAVE_OR_DISCARD_THE_UNSAVED_CHANGES_IN_THIS')));
  }

  const namesToMark = new Set(names);
  const variables = environment.variables.map((variable) => (namesToMark.has(variable.name) ? { ...variable, secret: true } : variable));
  return dispatch(saveEnvironment(variables, environmentUid, collectionUid));
};

// Takes a credential typed into a request header, parameter or auth field, stores it as a secret variable in the
// active environment and puts `{{variable}}` in its place. An identical value already stored as a secret there is
// reused, so one token pasted into many requests ends up in one variable.
export const moveRequestValueToSecretVariable = ({ collectionUid, itemUid, source }) => async (dispatch, getState) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  if (!collection) {
    throw new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND'));
  }

  const environment = collection.activeEnvironmentUid ? findEnvironmentInCollection(collection, collection.activeEnvironmentUid) : null;
  if (!environment) {
    throw new Error(i18n.t('ERRORS.SELECT_AN_ENVIRONMENT_TO_STORE_THE_SECRET_IN'));
  }
  if (collection.environmentsDraft?.environmentUid === environment.uid) {
    throw new Error(i18n.t('ERRORS.SAVE_OR_DISCARD_THE_UNSAVED_CHANGES_IN_THE'));
  }

  const item = findItemInCollection(cloneDeep(collection), itemUid);
  if (!item?.request) {
    throw new Error(i18n.t('ERRORS.NOT_ABLE_TO_LOCATE_THE_REQUEST'));
  }
  if (item.draft) {
    throw new Error(i18n.t('ERRORS.SAVE_OR_DISCARD_THE_UNSAVED_CHANGES_IN_THIS_2'));
  }
  const tempDirectory = getState().collections.tempDirectories?.[collectionUid];
  if (tempDirectory && item.pathname.startsWith(tempDirectory)) {
    throw new Error(i18n.t('ERRORS.SAVE_THIS_REQUEST_TO_THE_COLLECTION_FIRST'));
  }

  const currentValue = readSourceValue(item.request, source);
  if (currentValue === null) {
    throw new Error(i18n.t('ERRORS.THE_VALUE_IS_NOT_IN_THE_REQUEST_ANY'));
  }

  const { prefix, secret } = splitSchemePrefix(currentValue);
  const reusable = environment.variables.find((variable) => variable.secret && variable.value === secret);
  const variableName = reusable ? reusable.name : uniqueVariableName(suggestSecretVariableName(source), environment.variables);

  if (!reusable) {
    const variables = [...environment.variables, { uid: uuid(), name: variableName, value: secret, type: 'text', enabled: true, secret: true }];
    await dispatch(saveEnvironment(variables, environment.uid, collectionUid));
  }

  writeSourceValue(item.request, source, `${prefix}{{${variableName}}}`);
  const itemToSave = transformRequestToSaveToFilesystem(item);
  const validatedItem = await itemSchema.validate(itemToSave);
  await window.ipcRenderer.invoke('renderer:save-request', item.pathname, validatedItem, collection.format);

  return variableName;
};

export const updateEnvironmentColor = (environmentUid, color, collectionUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const collectionCopy = cloneDeep(collection);
    const environment = findEnvironmentInCollection(collectionCopy, environmentUid);
    if (!environment) {
      return reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
    }

    environment.color = color;
    const { ipcRenderer } = window;
    ipcRenderer.invoke('renderer:update-environment-color', collection.pathname, environment.name, color)
      .then(() => {
        dispatch(_updateEnvironmentColor({ environmentUid, color, collectionUid }));
        resolve();
      })
      .catch(reject);
  });
};

export const saveEnvironmentExtends = ({ environmentUid, inheritedEnvironmentName, collectionUid }) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const environment = findEnvironmentInCollection(collection, environmentUid);
    if (!environment) {
      return reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
    }

    const { ipcRenderer } = window;
    ipcRenderer
      .invoke('renderer:save-environment-extends', collection.pathname, environment.name, inheritedEnvironmentName)
      .then(() => {
        dispatch(_saveEnvironmentExtends({ environmentUid, collectionUid, extends: inheritedEnvironmentName }));
        resolve();
      })
      .catch(reject);
  });
};

/**
 * Update a variable value directly in the file without affecting draft state
 * @param {string} pathname - File path
 * @param {Object} variable - Variable object with uid, name, value, type, enabled
 * @param {string} scopeType - Type of scope ('request', 'folder', 'collection')
 * @param {string} collectionUid - Collection UID
 * @param {string} itemUid - Item/Folder UID (for request/folder)
 */
const updateVariableInFile = (pathname, variable, scopeType, collectionUid, itemUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const { ipcRenderer } = window;

    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const collectionCopy = cloneDeep(collection);

    ipcRenderer
      .invoke('renderer:update-variable-in-file', pathname, variable, scopeType, collectionCopy.root, collectionCopy.format)
      .then(() => {
        // Update Redux state to reflect the change
        if (scopeType === 'request') {
          dispatch({
            type: 'collections/updateRequestVarValue',
            payload: { collectionUid, itemUid, variable }
          });
        } else if (scopeType === 'folder') {
          dispatch({
            type: 'collections/updateFolderVarValue',
            payload: { collectionUid, folderUid: itemUid, variable }
          });
        } else if (scopeType === 'collection') {
          dispatch({
            type: 'collections/updateCollectionVarValue',
            payload: { collectionUid, variable }
          });
        }

        resolve();
      })
      .catch(reject);
  });
};

/**
 * Helper: Execute update action with toast notification
 * @param {Function} action - The action to dispatch
 * @param {string} successMessage - Success toast message
 * @returns {Promise}
 */
const executeVariableUpdate = (dispatch, action, successMessage) => {
  return dispatch(action)
    .then(() => {
      toast.success(successMessage);
    });
};

/**
 * @returns {{ variable: Object|undefined, updatedVariables: Array }} `variable` is the pre-existing
 *   entry that was updated, or undefined when a new one was appended instead.
 */
const withDataType = (variable, dataType) => {
  const next = { ...variable };

  if (dataType === undefined) {
    return next;
  }

  if (dataType === 'string') {
    delete next.dataType;
  } else {
    next.dataType = dataType;
  }

  return next;
};

const resolveOrCreateEnabledVariable = (variables, variableName, newValue, secret, dataType) => {
  const variable = resolveEnabledVariable(variables, variableName);
  const newVariable = withDataType(
    { uid: uuid(), name: variableName, value: newValue, type: 'text', enabled: true, secret: !!secret },
    dataType
  );

  const updatedVariables = variable
    ? variables.map((v) =>
        v.uid === variable.uid ? withDataType({ ...v, value: newValue, secret: v.secret || !!secret }, dataType) : v
      )
    : [...(variables || []), newVariable];

  return { variable, updatedVariables };
};

/** The environment and its variables, taken from the unsaved draft when one exists. */
const getEnvironmentWithDraftVariables = (state, collection, environmentScope, environmentUid) => {
  const isGlobal = environmentScope === VARIABLE_ADD_SCOPES.GLOBAL;
  const environments = isGlobal ? state.globalEnvironments.globalEnvironments : collection?.environments;
  const draft = isGlobal ? state.globalEnvironments.globalEnvironmentDraft : collection?.environmentsDraft;

  const environment = find(environments, (env) => env.uid === environmentUid);
  const hasDraft = draft?.environmentUid === environmentUid;
  return { environment, hasDraft, variables: hasDraft ? draft.variables : environment?.variables };
};

/** Applies `update` to the environment variables, saves them, and clears the draft so it can't undo the change. */
const updateEnvironmentVariables = ({ collection, environmentScope, environmentUid, update }) => (dispatch, getState) => {
  const { environment, hasDraft, variables } = getEnvironmentWithDraftVariables(getState(), collection, environmentScope, environmentUid);
  if (!environment) {
    return Promise.reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
  }

  let updatedVariables;
  try {
    updatedVariables = update(variables || [], environment);
  } catch (error) {
    return Promise.reject(error);
  }

  const isGlobal = environmentScope === VARIABLE_ADD_SCOPES.GLOBAL;
  const save = isGlobal
    ? dispatch(saveGlobalEnvironment({ variables: updatedVariables, environmentUid }))
    : dispatch(saveEnvironment(updatedVariables, environmentUid, collection.uid));

  return save.then(() => {
    if (hasDraft) {
      dispatch(isGlobal ? clearGlobalEnvironmentDraft() : clearEnvironmentsDraft({ collectionUid: collection.uid }));
    }
  });
};

/** Adds a new secret to the active global or collection environment. Rejects a name that already exists there. */
export const addSecretToEnvironment = ({ collectionUid, environmentScope, name, value }) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  const environmentUid = environmentScope === VARIABLE_ADD_SCOPES.GLOBAL
    ? state.globalEnvironments.activeGlobalEnvironmentUid
    : collection?.activeEnvironmentUid;

  if (!environmentUid) {
    return Promise.reject(new Error(i18n.t('ERRORS.NO_ENVIRONMENT_SELECTED')));
  }

  return dispatch(updateEnvironmentVariables({
    collection,
    environmentScope,
    environmentUid,
    update: (variables, environment) => {
      if (variables.some((variable) => variable.name === name && variable.secret)) {
        throw new Error(i18n.t('ERRORS.ALREADY_EXISTS_IN', { name, environmentName: environment.name }));
      }
      return resolveOrCreateEnabledVariable(variables, name, value, true).updatedVariables;
    }
  }));
};

/** Sets `secret: true` on one environment row and keeps its value. */
export const markEnvironmentVariableAsSecret = ({ collectionUid, environmentScope, environmentUid, variableUid }) => (dispatch, getState) => (
  dispatch(updateEnvironmentVariables({
    collection: findCollectionByUid(getState().collections.collections, collectionUid),
    environmentScope,
    environmentUid,
    update: (variables) => {
      if (!variables.some((variable) => variable.uid === variableUid)) {
        throw new Error(i18n.t('ERRORS.VARIABLE_NOT_FOUND'));
      }
      return variables.map((variable) => (variable.uid === variableUid ? { ...variable, secret: true } : variable));
    }
  }))
);

/** Deletes a request, folder or collection var from its owner's draft. */
export const removeVariableFromScope = ({ collectionUid, scope, ownerUid, variableUid }) => (dispatch) => {
  if (scope === VARIABLE_ADD_SCOPES.REQUEST) {
    dispatch(deleteVar({ collectionUid, itemUid: ownerUid, type: 'request', varUid: variableUid }));
  } else if (scope === VARIABLE_ADD_SCOPES.FOLDER) {
    dispatch(deleteFolderVar({ collectionUid, folderUid: ownerUid, type: 'request', varUid: variableUid }));
  } else {
    dispatch(deleteCollectionVar({ collectionUid, type: 'request', varUid: variableUid }));
  }
};

/**
 * Update a variable value in its detected scope (inline editing)
 * @param {string} variableName - Name of the variable to update
 * @param {string} newValue - New value for the variable
 * @param {Object} scopeInfo - Scope information from getVariableScope()
 * @param {string} collectionUid - Collection UID
 */
export const updateVariableInScope = (variableName, newValue, scopeInfo, collectionUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    if (!scopeInfo || !variableName) {
      return reject(new Error(i18n.t('ERRORS.INVALID_SCOPE_INFORMATION_OR_VARIABLE_NAME')));
    }

    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);

    try {
      const { type, data } = scopeInfo;

      // Handle read-only variables early. These reject with the message the user should see — the
      // caller surfaces every rejection from here, so toasting as well would double up.
      if (type === 'process.env') {
        return reject(new Error(i18n.t('ERRORS.PROCESS_ENVIRONMENT_VARIABLES_CANNOT_BE_EDITED')));
      }

      if (type === 'runtime' || (collection && collection.runtimeVariables && collection.runtimeVariables[variableName])) {
        return reject(new Error(i18n.t('ERRORS.RUNTIME_VARIABLES_ARE_SET_BY_SCRIPTS_AND_CANNOT')));
      }

      // Validate collection for non-global scopes
      if (type !== 'global' && !collection) {
        return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
      }

      switch (type) {
        case 'environment': {
          const environment = findEnvironmentInCollection(collection, data.environment?.uid);

          if (!environment) {
            return reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
          }

          const { variable, updatedVariables } = resolveOrCreateEnabledVariable(environment.variables, variableName, newValue, data.secret, data.dataType);

          // not pre-resolving a secret-name collision here
          // saveEnvironment's writesCollidingSecrets guard rejects it instead.
          return dispatch(saveEnvironment(updatedVariables, environment.uid, collectionUid))
            .then(() => {
              toast.success(i18n.t(variable ? 'REDUX_STORE.VARIABLE_UPDATED' : 'REDUX_STORE.VARIABLE_CREATED', { name: variableName }));
            })
            .then(resolve)
            .catch(reject);
        }

        case 'collection': {
          const { variable } = data;

          if (variable) {
            // Update existing variable in draft
            dispatch(updateCollectionVar({
              collectionUid,
              type: 'request',
              var: withDataType({ ...variable, value: newValue }, data.dataType)
            }));
          } else {
            // Create new variable in draft with actual values
            dispatch(addCollectionVar({
              collectionUid,
              type: 'request',
              var: withDataType({ name: variableName, value: newValue, enabled: true }, data.dataType)
            }));
          }

          // Save collection root to persist the changes
          return dispatch(saveCollectionSettings(collectionUid))
            .then(resolve)
            .catch(reject);
        }

        case 'folder': {
          const { folder, variable } = data;

          if (variable) {
            // Update existing variable in draft
            dispatch(updateFolderVar({
              collectionUid,
              folderUid: folder.uid,
              type: 'request',
              var: withDataType({ ...variable, value: newValue }, data.dataType)
            }));
          } else {
            // Create new variable in draft with actual values
            dispatch(addFolderVar({
              collectionUid,
              folderUid: folder.uid,
              type: 'request',
              var: withDataType({ name: variableName, value: newValue, enabled: true }, data.dataType)
            }));
          }

          // Save folder root to persist the changes
          return dispatch(saveFolderRoot(collectionUid, folder.uid))
            .then(resolve)
            .catch(reject);
        }

        case 'request': {
          const { item, variable } = data;

          if (variable) {
            // Update existing variable in draft
            dispatch(updateVar({
              collectionUid,
              itemUid: item.uid,
              type: 'request',
              var: withDataType({ ...variable, value: newValue }, data.dataType)
            }));
          } else {
            // Create new variable in draft with actual values
            dispatch(addVar({
              collectionUid,
              itemUid: item.uid,
              type: 'request',
              var: withDataType({ name: variableName, value: newValue, local: false, enabled: true }, data.dataType)
            }));
          }

          // Save request to persist the changes
          return dispatch(saveRequest(item.uid, collectionUid, true))
            .then(resolve)
            .catch(reject);
        }

        case 'global': {
          const globalEnvironments = state.globalEnvironments?.globalEnvironments || [];
          const activeGlobalEnvUid = state.globalEnvironments?.activeGlobalEnvironmentUid;

          if (!activeGlobalEnvUid) {
            return reject(new Error(i18n.t('ERRORS.NO_ACTIVE_GLOBAL_ENVIRONMENT')));
          }

          const environment = globalEnvironments.find((env) => env.uid === activeGlobalEnvUid);

          if (!environment) {
            return reject(new Error(i18n.t('ERRORS.GLOBAL_ENVIRONMENT_NOT_FOUND')));
          }

          const { variable, updatedVariables } = resolveOrCreateEnabledVariable(environment.variables, variableName, newValue, data.secret, data.dataType);

          // Deliberately not pre-resolving a secret-name collision here.
          // saveEnvironment's writesCollidingSecrets guard rejects it instead
          return dispatch(saveGlobalEnvironment({
            variables: updatedVariables,
            environmentUid: activeGlobalEnvUid
          }))
            .then(() => {
              toast.success(i18n.t(variable ? 'REDUX_STORE.VARIABLE_UPDATED' : 'REDUX_STORE.VARIABLE_CREATED', { name: variableName }));
            })
            .then(resolve)
            .catch(reject);
        }
        case 'pathParam': {
          const { item } = data;
          const params = item.draft ? get(item, 'draft.request.params', []) : get(item, 'request.params', []);
          const pathParam = params.find((p) => p.type === 'path' && p.name === variableName);

          if (pathParam) {
            const updatedParam = { ...pathParam, value: newValue };
            dispatch(updatePathParam({
              pathParam: updatedParam,
              itemUid: item.uid,
              collectionUid: collection.uid
            }));
          }
          return dispatch(saveRequest(item.uid, collection.uid, true))
            .then(resolve)
            .catch(reject);
        }
        default:
          return reject(new Error(i18n.t('ERRORS.UNKNOWN_SCOPE_TYPE', { type })));
      }
    } catch (error) {
      toast.error(i18n.t('REDUX_STORE.FAILED_TO_UPDATE_VARIABLE', { message: error.message }));
      reject(error);
    }
  });
};

// Clears all three script-driven baselines for a given collection:
//   collection-scope env baseline, collection-scope coll-vars baseline, and the
//   workspace-scope global-env baseline. Call at the start of any request kickoff
//   path so a stale baseline from a previous send can't leak into draft merging.
export const clearScriptVariableBaselines = (collectionUid) => (dispatch) => {
  dispatch(_clearScriptCollectionBaselines({ collectionUid }));
  dispatch(_clearScriptGlobalEnvBaseline());
};

export const persistActiveEnvironment = (collectionUid) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  if (!collection) return;

  const environment = findEnvironmentInCollection(collection, collection.activeEnvironmentUid);
  if (!environment) return;

  if (collection._scriptEnvBaseline) {
    // Baseline exists — a draft was flushed earlier in this request cycle.
    // Write to disk silently (without dispatching _saveEnvironment) to avoid
    // racing with file-watcher callbacks.
    const envCopy = { ...environment };
    const { ipcRenderer } = window;
    environmentSchema
      .validate(envCopy)
      .then((validatedEnvironment) => ipcRenderer.invoke('renderer:save-environment', collection.pathname, validatedEnvironment))
      .catch((err) => console.error('Failed to persist environment during script execution:', err));
    return;
  }

  dispatch(saveEnvironment(environment.variables, environment.uid, collectionUid))
    .catch((err) => console.error('Failed to persist environment during script execution:', err));
};

export const collectionVariablesUpdateEvent = ({ collectionVariables, collectionUid }) => (dispatch, getState) => {
  if (!collectionVariables || !collectionUid) return;

  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  if (!collection) return;

  const savedVars = get(collection, 'root.request.vars.req', []);
  const draftVars = collection.draft?.root
    ? get(collection, 'draft.root.request.vars.req', null)
    : null;

  let baseline = collection._scriptCollVarBaseline || null;

  if (!baseline && draftVars) {
    baseline = {};
    savedVars.forEach((v) => {
      if (v.enabled) baseline[v.name] = v.value;
    });
    dispatch(setScriptCollVarBaseline({ collectionUid, baseline }));
  }

  let vars = cloneDeep(draftVars || savedVars);

  vars = applyScriptEnvVars(vars, collectionVariables, baseline);

  // Re-infer dataType only for vars the script actually modified; baseline-mode no-op writes
  // must NOT overwrite a user's in-progress draft type change.
  const modifiedKeys = getScriptModifiedKeys(collectionVariables, baseline);
  modifiedKeys.forEach((name) => {
    const existing = vars.find((v) => v.name === name);
    if (!existing) return;
    const inferred = getDataTypeFromValue(collectionVariables[name]);
    if (inferred === 'string') {
      delete existing.dataType;
    } else {
      existing.dataType = inferred;
    }
  });

  dispatch(scriptUpdateCollectionVars({ collectionUid, vars }));

  // Save from root (not draft) so draft headers/auth/scripts are not persisted to disk.
  const fresh = findCollectionByUid(getState().collections.collections, collectionUid);
  if (fresh) {
    const collectionRootToSave = transformCollectionRootToSave({ root: fresh.root });
    const { ipcRenderer } = window;
    ipcRenderer.invoke('renderer:save-collection-root', fresh.pathname, collectionRootToSave, fresh.routejayConfig)
      .catch((err) => console.error('Failed to persist collection variables:', err));
  }
};

export const selectEnvironment = (environmentUid, collectionUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    const activeWorkspace = state.workspaces.workspaces.find((w) => w.uid === state.workspaces.activeWorkspaceUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const collectionCopy = cloneDeep(collection);

    const environment = environmentUid ? findEnvironmentInCollection(collectionCopy, environmentUid) : null;

    if (environmentUid && !environment) {
      return reject(new Error(i18n.t('ERRORS.ENVIRONMENT_NOT_FOUND')));
    }

    const { ipcRenderer } = window;
    ipcRenderer.invoke('renderer:update-ui-state-snapshot', {
      type: 'COLLECTION_ENVIRONMENT',
      data: {
        collectionPath: collection?.pathname,
        workspacePathname: activeWorkspace?.pathname || null,
        environmentPath: getCollectionEnvironmentPath(collection, environment),
        selectedEnvironment: environment?.name || ''
      }
    });

    dispatch(clearScriptVariableBaselines(collectionUid));

    dispatch(_selectEnvironment({ environmentUid, collectionUid }));
    resolve();
  });
};

export const selectSidebarRange = ({ uid, searchText }) => (dispatch, getState) => {
  const state = getState();
  const { collections, collectionSortOrder, lastClickedSidebarUid } = state.collections;
  const { workspaces, activeWorkspaceUid } = state.workspaces;
  const activeWorkspace = workspaces.find((w) => w.uid === activeWorkspaceUid) || workspaces.find((w) => w.type === 'default');

  const sidebarEntries = buildSidebarEntries({ collections, workspaces, activeWorkspace, collectionSortOrder });
  const visibleUids = getVisibleSidebarUidsInOrder({ sidebarEntries, searchText });

  const clickedIndex = visibleUids.indexOf(uid);
  if (clickedIndex === -1) return;

  const lastClickedIndex = visibleUids.indexOf(lastClickedSidebarUid);
  const anchorIndex = lastClickedIndex === -1 ? clickedIndex : lastClickedIndex;
  const start = Math.min(anchorIndex, clickedIndex);
  const end = Math.max(anchorIndex, clickedIndex);
  dispatch(setSidebarSelection(visibleUids.slice(start, end + 1)));
};

export const removeCollection = (collectionUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }
    const { ipcRenderer } = window;

    // Get active workspace to determine which workspace we're removing from
    const { workspaces } = state;
    const activeWorkspace = workspaces.workspaces.find((w) => w.uid === workspaces.activeWorkspaceUid);

    let workspaceId = 'default';
    if (activeWorkspace) {
      if (activeWorkspace.pathname) {
        workspaceId = activeWorkspace.pathname;
      } else {
        workspaceId = activeWorkspace.uid;
      }
    }

    ipcRenderer
      .invoke('renderer:remove-collection', collection.pathname, collectionUid, workspaceId)
      .then(() => {
        // Check if the collection still exists in other workspaces
        return ipcRenderer.invoke('renderer:get-collection-workspaces', collection.pathname);
      })
      .then((remainingWorkspaces) => {
        // Close tabs for this collection
        dispatch(closeAllCollectionTabs({ collectionUid }));

        // Remove collection from workspace in Redux state
        if (activeWorkspace) {
          dispatch(removeCollectionFromWorkspace({
            workspaceUid: activeWorkspace.uid,
            collectionLocation: collection.pathname
          }));
        }

        dispatch(ensureActiveTabInCurrentWorkspace());

        // Only remove from Redux if no workspaces remain
        if (!remainingWorkspaces || remainingWorkspaces.length === 0) {
          return waitForNextTick().then(() => {
            dispatch(_removeCollection({
              collectionUid: collectionUid
            }));
          });
        } else {
          // Collection still exists in other workspaces
        }
      })
      .then(resolve)
      .catch(reject);
  });
};

// Move an external collection into the workspace's collections directory
export const moveCollectionToWorkspace = (collectionUid) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const { workspaces } = state;
    const activeWorkspace = workspaces.workspaces.find((w) => w.uid === workspaces.activeWorkspaceUid);

    if (!activeWorkspace || !activeWorkspace.pathname) {
      return reject(new Error(i18n.t('ERRORS.NO_ACTIVE_WORKSPACE_FOUND')));
    }

    if (!isPathExternalToBasePath(activeWorkspace.pathname, collection.pathname)) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_IS_ALREADY_INSIDE_THE_WORKSPACE')));
    }

    const { ipcRenderer } = window;

    ipcRenderer
      .invoke('renderer:move-collection-to-workspace', {
        workspacePath: activeWorkspace.pathname,
        collectionPath: collection.pathname,
        collectionUid,
        collectionName: collection.name
      })
      .then(async (result) => {
        dispatch(closeAllCollectionTabs({ collectionUid }));
        dispatch(removeCollectionFromWorkspace({
          workspaceUid: activeWorkspace.uid,
          collectionLocation: collection.pathname
        }));
        await waitForNextTick();
        dispatch(_removeCollection({ collectionUid }));

        if (result?.newPath) {
          const openResult = await dispatch(openMultipleCollections([result.newPath], { workspacePath: activeWorkspace.pathname }));
          const reopened = (openResult?.opened || []).some(
            (openedPath) => normalizePath(openedPath) === normalizePath(result.newPath)
          );
          if (!reopened) {
            throw new Error(i18n.t('ERRORS.COLLECTION_WAS_MOVED_INTO_THE_WORKSPACE_BUT_COULD'));
          }
        }
        dispatch(ensureActiveTabInCurrentWorkspace());
      })
      .then(resolve)
      .catch(reject);
  });
};

export const browseDirectory = () => (dispatch, getState) => {
  const { ipcRenderer } = window;

  return new Promise((resolve, reject) => {
    ipcRenderer.invoke('renderer:browse-directory').then(resolve).catch(reject);
  });
};

export const browseDirectories = () => (dispatch, getState) => {
  const { ipcRenderer } = window;

  return new Promise((resolve, reject) => {
    ipcRenderer.invoke('renderer:browse-directories').then(resolve).catch(reject);
  });
};

export const browseFiles = (filters, properties) => (_dispatch, _getState) => {
  const { ipcRenderer } = window;

  return new Promise((resolve, reject) => {
    ipcRenderer.invoke('renderer:browse-files', filters, properties).then(resolve).catch(reject);
  });
};

export const exportCollectionToPostman = (location, fileName, content, overwrite = false) => (_dispatch, _getState) => {
  const { ipcRenderer } = window;

  return new Promise((resolve, reject) => {
    ipcRenderer
      .invoke('renderer:export-collection-postman', location, fileName, content, overwrite)
      .then(resolve)
      .catch(reject);
  });
};

export const saveCollectionSettings = (collectionUid, routejayConfig = null, silent = false) => async (dispatch, getState) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  if (!collection) {
    throw new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND'));
  }

  const { ipcRenderer } = window;
  const collectionRootToSave = transformCollectionRootToSave(collection);
  const routejayConfigToSave = routejayConfig || collection.draft?.routejayConfig;

  try {
    // In yml both calls rewrite the single opencollection.yml (root + config), unlike bru where they
    // write collection.bru and bruno.json. Pass the same draft-aware data to both and await sequentially.
    await ipcRenderer.invoke(
      'renderer:save-collection-root',
      collection.pathname,
      collectionRootToSave,
      routejayConfigToSave || collection.routejayConfig
    );

    if (routejayConfigToSave) {
      await ipcRenderer.invoke(
        'renderer:update-routejay-config',
        routejayConfigToSave,
        collection.pathname,
        collectionRootToSave
      );
    }

    if (!silent) {
      toast.success(i18n.t('REDUX_STORE.COLLECTION_SETTINGS_SAVED_SUCCESSFULLY'));
    }
    dispatch(saveCollectionDraft({ collectionUid }));
  } catch (err) {
    toast.error(i18n.t('REDUX_STORE.FAILED_TO_SAVE_COLLECTION_SETTINGS'));
    throw err;
  }
};

export const updateRoutejayConfig = (routejayConfig, collectionUid) => (dispatch, getState) => {
  const state = getState();

  const collection = findCollectionByUid(state.collections.collections, collectionUid);

  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const { ipcRenderer } = window;
    ipcRenderer
      .invoke('renderer:update-routejay-config', routejayConfig, collection.pathname, collection.root)
      .then(resolve)
      .catch(reject);
  });
};

export const ignoreFolder = (itemUid, collectionUid) => (dispatch, getState) => {
  const state = getState();
  const collection = findCollectionByUid(state.collections.collections, collectionUid);

  return new Promise((resolve, reject) => {
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    const item = findItemInCollection(collection, itemUid);
    if (!item) {
      return reject(new Error(i18n.t('ERRORS.UNABLE_TO_LOCATE_ITEM')));
    }

    const { ipcRenderer } = window;
    ipcRenderer
      .invoke('renderer:ignore-folder', collectionUid, collection.pathname, collection.root, collection.routejayConfig || {}, item.pathname)
      .then((updatedRoutejayConfig) => {
        dispatch(_routejayConfigUpdateEvent({ collectionUid, routejayConfig: updatedRoutejayConfig }));
        dispatch(_deleteItemFromState({ itemUid, collectionUid }));
        resolve();
      })
      .catch(reject);
  });
};

/**
 * Opens a scratch collection and creates it in Redux state.
 * This is a simplified version of openCollectionEvent for scratch collections,
 * without workspace management, toasts, or sidebar toggles.
 *
 * @param {string} uid - The unique identifier for the scratch collection
 * @param {string} pathname - The filesystem path to the scratch collection
 * @param {Object} routejayConfig - The Routejay configuration object for the collection
 * @returns {Promise} Resolves when the collection is created, rejects on error
 */
export const openScratchCollectionEvent = (uid, pathname, routejayConfig) => (dispatch, getState) => {
  const { ipcRenderer } = window;

  return new Promise((resolve, reject) => {
    const state = getState();
    const existingCollection = state.collections.collections.find(
      (c) => normalizePath(c.pathname) === normalizePath(pathname)
    );

    if (existingCollection) {
      resolve();
      return;
    }

    const collection = {
      version: '1',
      uid,
      name: routejayConfig.name,
      pathname,
      items: [],
      runtimeVariables: {},
      routejayConfig
    };

    ipcRenderer
      .invoke('renderer:get-collection-security-config', pathname)
      .then((securityConfig) => {
        collectionSchema
          .validate(collection)
          .then(() => dispatch(_createCollection({ ...collection, securityConfig })))
          .then(resolve)
          .catch(reject);
      })
      .catch(reject);
  });
};

export const openCollectionEvent = (uid, pathname, routejayConfig, options = {}) => (dispatch, getState) => {
  const { ipcRenderer } = window;

  return new Promise((resolve, reject) => {
    const state = getState();
    const activeWorkspace = state.workspaces.workspaces.find((w) => w.uid === state.workspaces.activeWorkspaceUid);
    const workspaceProcessEnvVariables = activeWorkspace?.processEnvVariables || {};

    const existingCollection = state.collections.collections.find(
      (c) => normalizePath(c.pathname) === normalizePath(pathname)
    );

    const isAlreadyInWorkspace = activeWorkspace?.collections?.some(
      (c) => normalizePath(c.path) === normalizePath(pathname)
    );

    if (existingCollection && isAlreadyInWorkspace) {
      if (!options.silent) {
        toast.success(i18n.t('REDUX_STORE.COLLECTION_IS_ALREADY_OPENED'));
      }
      resolve();
      return;
    }

    if (existingCollection) {
      if (activeWorkspace) {
        const workspaceCollection = {
          name: routejayConfig.name,
          path: pathname
        };

        ipcRenderer
          .invoke('renderer:add-collection-to-workspace', activeWorkspace.pathname, workspaceCollection)
          .then(() => {
            if (!options.silent) {
              toast.success(i18n.t('REDUX_STORE.COLLECTION_ADDED_TO_WORKSPACE'));
            }
          })
          .catch((err) => {
            console.error('Failed to add collection to workspace', err);
            toast.error(i18n.t('REDUX_STORE.FAILED_TO_ADD_COLLECTION_TO_WORKSPACE'));
          });
      }

      dispatch(workspaceEnvUpdateEvent({ processEnvVariables: workspaceProcessEnvVariables }));

      const workspacePathname = activeWorkspace?.pathname || null;

      ipcRenderer.invoke('renderer:snapshot:get')
        .then((snapshot) => hydrateSnapshotLookups(snapshot || {}))
        .then((snapshotLookups) => hydrateCollectionTabs(
          existingCollection,
          dispatch,
          restoreTabs,
          snapshotLookups,
          workspacePathname,
          true
        ))
        .catch(() => null)
        .finally(resolve);
      return;
    }

    const collection = {
      version: '1',
      uid: uid,
      name: routejayConfig.name,
      pathname: pathname,
      items: [],
      runtimeVariables: {},
      workspaceProcessEnvVariables,
      routejayConfig: routejayConfig
    };

    ipcRenderer.invoke('renderer:get-collection-security-config', pathname).then((securityConfig) => {
      collectionSchema
        .validate(collection)
        .then(() => dispatch(_createCollection({ ...collection, securityConfig })))
        .then(() => {
          const currentState = getState();

          const currentWorkspace = currentState.workspaces.workspaces.find(
            (w) => w.uid === currentState.workspaces.activeWorkspaceUid
          );

          if (currentWorkspace) {
            ipcRenderer.invoke('renderer:set-collection-workspace', uid, currentWorkspace.pathname);

            const alreadyInWorkspace = currentWorkspace.collections?.some(
              (c) => normalizePath(c.path) === normalizePath(pathname)
            );

            if (!alreadyInWorkspace) {
              const workspaceCollection = {
                name: routejayConfig.name,
                path: pathname
              };

              ipcRenderer
                .invoke('renderer:add-collection-to-workspace', currentWorkspace.pathname, workspaceCollection)
                .catch((err) => {
                  console.error('Failed to add collection to workspace', err);
                  toast.error(i18n.t('REDUX_STORE.FAILED_TO_ADD_COLLECTION_TO_WORKSPACE'));
                });
            }
          }

          resolve();
        })
        .catch(reject);
    });
  });
};

export const createCollection = (collectionName, collectionFolderName, collectionLocation, options = {}) => (dispatch, getState) => {
  const { ipcRenderer } = window;

  if (!options.workspaceId) {
    const { workspaces } = getState();
    const activeWorkspace = workspaces.workspaces.find((w) => w.uid === workspaces.activeWorkspaceUid);

    if (activeWorkspace && activeWorkspace.pathname) {
      options.workspaceId = activeWorkspace.pathname;
    } else {
      options.workspaceId = 'default';
    }
  }

  return new Promise((resolve, reject) => {
    ipcRenderer
      .invoke('renderer:create-collection', collectionName, collectionFolderName, collectionLocation, options)
      .then(resolve)
      .catch(reject);
  });
};
export const cloneCollection = (collectionName, collectionFolderName, collectionLocation, previousPath) => () => {
  const { ipcRenderer } = window;

  return ipcRenderer.invoke(
    'renderer:clone-collection',
    collectionName,
    collectionFolderName,
    collectionLocation,
    previousPath
  );
};
export const openMultipleCollections = (collectionPaths, options = {}) => () => {
  return new Promise((resolve, reject) => {
    const { ipcRenderer } = window;

    ipcRenderer.invoke('renderer:open-multiple-collections', collectionPaths, options)
      .then(resolve)
      .catch((err) => {
        reject();
      });
  });
};

export const collectionAddEnvFileEvent = (payload) => (dispatch, getState) => {
  const { data: environment, meta } = payload;

  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, meta.collectionUid);
    const activeWorkspace = state.workspaces.workspaces.find((w) => w.uid === state.workspaces.activeWorkspaceUid);
    const shouldPersistSelectionFromLastAction = collection?.lastAction?.type === 'ADD_ENVIRONMENT'
      && collection?.lastAction?.payload === environment?.name;
    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    environmentSchema
      .validate(environment)
      .then(() => {
        const environmentWithPath = {
          ...environment,
          pathname: meta?.pathname || environment?.pathname
        };

        return environmentWithPath;
      })
      .then((environmentWithPath) =>
        dispatch(
          _collectionAddEnvFileEvent({
            environment: environmentWithPath,
            collectionUid: meta.collectionUid
          })
        )
      )
      .then(() => {
        if (!shouldPersistSelectionFromLastAction) {
          return;
        }

        const { ipcRenderer } = window;
        ipcRenderer.invoke('renderer:update-ui-state-snapshot', {
          type: 'COLLECTION_ENVIRONMENT',
          data: {
            collectionPath: collection?.pathname,
            workspacePathname: activeWorkspace?.pathname || null,
            environmentPath: getCollectionEnvironmentPath(collection, environment, environment?.pathname),
            selectedEnvironment: environment?.name || ''
          }
        });
      })
      .then(resolve)
      .catch(reject);
  });
};

export const importCollection = (collection, collectionLocation, options = {}) => (dispatch, getState) => {
  return new Promise(async (resolve, reject) => {
    const { ipcRenderer } = window;

    try {
      const state = getState();
      const activeWorkspace = state.workspaces.workspaces.find((w) => w.uid === state.workspaces.activeWorkspaceUid);
      const isMultiple = Array.isArray(collection);

      const result = await ipcRenderer.invoke('renderer:import-collection', collection, collectionLocation, {
        format: options.format || DEFAULT_COLLECTION_FORMAT,
        rawOpenAPISpecs: options.rawOpenAPISpecs
      });
      const importedPaths = result.success.items;

      if (importedPaths.length > 0 && activeWorkspace && activeWorkspace.pathname && activeWorkspace.type !== 'default') {
        for (const importedItem of importedPaths) {
          const workspaceCollection = {
            name: importedItem.name,
            path: importedItem.path
          };
          await ipcRenderer.invoke('renderer:add-collection-to-workspace', activeWorkspace.pathname, workspaceCollection);
        }
      }

      resolve(isMultiple ? importedPaths : importedPaths[0]);
    } catch (error) {
      reject(error);
    }
  });
};

export const importCollectionFromZip = (zipFilePath, collectionLocation) => async (dispatch, getState) => {
  const { ipcRenderer } = window;
  const state = getState();
  const activeWorkspace = state.workspaces.workspaces.find((w) => w.uid === state.workspaces.activeWorkspaceUid);

  const collectionPath = await ipcRenderer.invoke('renderer:import-collection-zip', zipFilePath, collectionLocation);

  if (activeWorkspace && activeWorkspace.pathname && activeWorkspace.type !== 'default') {
    const collectionName = path.basename(collectionPath);
    await ipcRenderer.invoke('renderer:add-collection-to-workspace', activeWorkspace.pathname, {
      name: collectionName,
      path: collectionPath
    });
  }

  return collectionPath;
};

/**
 * Updates Redux collection order and persists it to the active workspace's workspace.yml.
 */
export const moveCollectionAndPersist
  = ({ draggedItem, targetItem }) =>
    (dispatch, getState) => {
      const state = getState();
      const activeWorkspace = state.workspaces.workspaces.find(
        (w) => w.uid === state.workspaces.activeWorkspaceUid
      );
      if (!activeWorkspace?.pathname || !activeWorkspace.collections?.length) {
        return Promise.resolve();
      }

      const workspacePathSet = new Set(
        activeWorkspace.collections.map((wc) => normalizePath(wc.path))
      );
      const collectionsInWorkspace = state.collections.collections
        .filter((c) => workspacePathSet.has(normalizePath(c.pathname)));
      if (collectionsInWorkspace.length === 0) {
        return Promise.resolve();
      }

      const reordered = collectionsInWorkspace.filter((i) => i.uid !== draggedItem.uid);
      const targetIndex = reordered.findIndex((i) => i.uid === targetItem.uid);
      reordered.splice(targetIndex, 0, draggedItem);
      const collectionPaths = reordered.map((c) => c.pathname);

      return window.ipcRenderer
        .invoke('renderer:reorder-workspace-collections', activeWorkspace.pathname, collectionPaths)
        .then(() => {
          dispatch(moveCollection({ draggedItem, targetItem }));
        })
        .catch((err) => {
          console.error('Failed to reorder workspace collections', err);
          return Promise.reject(err);
        });
    };

export const saveCollectionSecurityConfig = (collectionUid, securityConfig) => (dispatch, getState) => {
  return new Promise((resolve, reject) => {
    const { ipcRenderer } = window;
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);

    ipcRenderer
      .invoke('renderer:save-collection-security-config', collection?.pathname, securityConfig)
      .then(async () => {
        await dispatch(setCollectionSecurityConfig({ collectionUid, securityConfig }));
        resolve();
      })
      .catch(reject);
  });
};

export const hydrateCollectionWithUiStateSnapshot = (payload) => (dispatch, getState) => {
  const collectionSnapshotData = payload;
  return new Promise((resolve, reject) => {
    const state = getState();
    try {
      if (!collectionSnapshotData) {
        resolve();
        return;
      }
      const { pathname } = collectionSnapshotData;
      const collection = findCollectionByPathname(state.collections.collections, pathname);
      const collectionCopy = cloneDeep(collection);
      const collectionUid = collectionCopy?.uid;

      // update selected environment
      // Precedence:
      //   1. The environment saved in the ui-state-snapshot always wins.
      //   2. The collection's configured default environment (routejayConfig.presets.defaultEnvironment)
      //      is applied ONLY the first time a collection is opened/imported.
      const environment = findCollectionEnvironmentFromSnapshot(collectionCopy, collectionSnapshotData);

      if (environment) {
        dispatch(_selectEnvironment({ environmentUid: environment?.uid, collectionUid }));
      } else if (collectionSnapshotData?.hasSnapshotEntry === false) {
        const defaultEnvironmentName = collectionCopy?.routejayConfig?.presets?.defaultEnvironment;
        if (defaultEnvironmentName && collectionUid) {
          // Apply the default now if its environment file is already loaded; otherwise mark
          // it pending so it's applied as soon as the file arrives (collectionAddEnvFileEvent).
          dispatch(_applyDefaultEnvironment({ collectionUid, defaultEnvironmentName }));
        }
      }

      if (collectionUid && collectionSnapshotData.runnerChoice && collection.runnerChoice === undefined) {
        dispatch(updateRunnerChoice({ collectionUid, runnerChoice: collectionSnapshotData.runnerChoice }));
      }

      // todo: add any other redux state that you want to save

      resolve();
    } catch (error) {
      reject(error);
    }
  });
};

// Puts the token saved on disk back into the collection state. Without it the Auth panel says "No token found"
// after a restart even though the next request would reuse the stored token.
export const loadStoredOauth2Credentials = ({ collectionUid, url, credentialsId }) => async (dispatch) => {
  const credentials = await window.ipcRenderer.invoke('renderer:get-stored-oauth2-credentials', {
    collectionUid,
    url,
    credentialsId
  });

  if (!credentials) {
    return null;
  }

  dispatch(collectionAddOauth2CredentialsByUrl({ credentials, url, collectionUid, credentialsId, folderUid: null, itemUid: null }));
  return credentials;
};

export const fetchOauth2Credentials = (payload) => async (dispatch, getState) => {
  const { request, collection, itemUid, folderUid } = payload;
  const state = getState();
  const { globalEnvironments, activeGlobalEnvironmentUid } = state.globalEnvironments;
  const globalEnvironmentVariables = getGlobalEnvironmentVariables({ globalEnvironments, activeGlobalEnvironmentUid });
  request.globalEnvironmentVariables = globalEnvironmentVariables;
  return new Promise((resolve, reject) => {
    window.ipcRenderer
      .invoke('renderer:fetch-oauth2-credentials', { itemUid, request, collection })
      .then(({ credentials, url, collectionUid, credentialsId, debugInfo }) => {
        dispatch(
          collectionAddOauth2CredentialsByUrl({
            credentials,
            url,
            collectionUid,
            credentialsId,
            debugInfo: safeParseJSON(safeStringifyJSON(debugInfo)),
            folderUid: folderUid || null,
            itemUid: !folderUid ? itemUid : null
          })
        );
        resolve(credentials);
      })
      .catch(reject);
  });
};

export const refreshOauth2Credentials = (payload) => async (dispatch, getState) => {
  const { request, collection, folderUid, itemUid } = payload;
  const state = getState();
  const { globalEnvironments, activeGlobalEnvironmentUid } = state.globalEnvironments;
  const globalEnvironmentVariables = getGlobalEnvironmentVariables({ globalEnvironments, activeGlobalEnvironmentUid });
  request.globalEnvironmentVariables = globalEnvironmentVariables;
  return new Promise((resolve, reject) => {
    window.ipcRenderer
      .invoke('renderer:refresh-oauth2-credentials', { itemUid, request, collection })
      .then(({ credentials, url, collectionUid, debugInfo, credentialsId }) => {
        dispatch(
          collectionAddOauth2CredentialsByUrl({
            credentials,
            url,
            collectionUid,
            credentialsId,
            debugInfo: safeParseJSON(safeStringifyJSON(debugInfo)),
            folderUid: folderUid || null,
            itemUid: !folderUid ? itemUid : null
          })
        );
        resolve(credentials);
      })
      .catch(reject);
  });
};

export const clearOauth2Cache = (payload) => async (dispatch, getState) => {
  const { collectionUid, url, credentialsId } = payload;
  return new Promise((resolve, reject) => {
    window.ipcRenderer
      .invoke('clear-oauth2-cache', collectionUid, url, credentialsId)
      .then(() => {
        dispatch(
          collectionClearOauth2CredentialsByUrlAndCredentialsId({
            url,
            collectionUid,
            credentialsId
          })
        );
        resolve();
      })
      .catch(reject);
  });
};

export const isOauth2AuthorizationRequestInProgress = () => async () => {
  return new Promise((resolve, reject) => {
    window.ipcRenderer
      .invoke('renderer:is-oauth2-authorization-request-in-progress')
      .then(resolve)
      .catch(reject);
  });
};

export const cancelOauth2AuthorizationRequest = () => async () => {
  return new Promise((resolve, reject) => {
    window.ipcRenderer
      .invoke('renderer:cancel-oauth2-authorization-request')
      .then(resolve)
      .catch(reject);
  });
};

// todo: could be removed
export const loadRequestViaWorker
  = ({ collectionUid, pathname }) =>
    (dispatch, getState) => {
      return new Promise(async (resolve, reject) => {
        const { ipcRenderer } = window;
        ipcRenderer.invoke('renderer:load-request-via-worker', { collectionUid, pathname }).then(resolve).catch(reject);
      });
    };

// todo: could be removed
export const loadRequest
  = ({ collectionUid, pathname }) =>
    (dispatch, getState) => {
      return new Promise(async (resolve, reject) => {
        const { ipcRenderer } = window;
        ipcRenderer.invoke('renderer:load-request', { collectionUid, pathname }).then(resolve).catch(reject);
      });
    };

export const loadLargeRequest
  = ({ collectionUid, pathname }) =>
    (dispatch, getState) => {
      return new Promise(async (resolve, reject) => {
        const { ipcRenderer } = window;
        ipcRenderer.invoke('renderer:load-large-request', { collectionUid, pathname }).then(resolve).catch(reject);
      });
    };

export const mountCollection
  = ({ collectionUid, collectionPathname, routejayConfig, skipTabRestore = false, workspacePathname = null }) =>
    (dispatch, getState) => {
      dispatch(updateCollectionMountStatus({ collectionUid, mountStatus: 'mounting' }));
      const fileCacheEnabled = getState().app?.preferences?.cache?.file?.enabled;
      const channel = fileCacheEnabled ? 'renderer:mount-collection-v2' : 'renderer:mount-collection';
      return new Promise(async (resolve, reject) => {
        callIpc(channel, { collectionUid, collectionPathname, routejayConfig, workspacePathname })
          .then(async (transientDirPath) => {
            dispatch(updateCollectionMountStatus({ collectionUid, mountStatus: 'mounted' }));
            dispatch(addTransientDirectory({ collectionUid, pathname: transientDirPath }));

            const collection = getState().collections.collections.find((c) => c.uid === collectionUid);
            if (collection?.pathname) {
              if (!skipTabRestore) {
                await hydrateCollectionTabs(collection, dispatch, restoreTabs, null, workspacePathname);
              }

              const collectionSnapshotState = await window.ipcRenderer
                .invoke('renderer:snapshot:get-collection', collection.pathname, workspacePathname)
                .catch(() => null);
              await dispatch(hydrateCollectionWithUiStateSnapshot(
                collectionSnapshotState
                  ? { pathname: collection.pathname, ...collectionSnapshotState, hasSnapshotEntry: true }
                  : { pathname: collection.pathname, hasSnapshotEntry: false }
              ));
            }
          })
          .then(resolve)
          .catch(() => {
            dispatch(updateCollectionMountStatus({ collectionUid, mountStatus: 'unmounted' }));
            reject();
          });
      });
    };

export const showInFolder = (collectionPath) => () => {
  return new Promise((resolve, reject) => {
    const { ipcRenderer } = window;
    ipcRenderer.invoke('renderer:show-in-folder', collectionPath).then(resolve).catch(reject);
  });
};

const RUN_DATA_FILTERS = [{ name: 'CSV, JSON', extensions: ['csv', 'tsv', 'json'] }];

/** Asks for the data file of the runner and keeps what the screen shows of it. The rows are read when the run starts. */
export const chooseRunData = (collectionUid) => async (dispatch) => {
  const [filePath] = (await dispatch(browseFiles(RUN_DATA_FILTERS, ['openFile']))) || [];
  if (!filePath) return;
  const { error, columns, rowCount } = await window.ipcRenderer.invoke('renderer:describe-run-data', filePath);
  if (error) {
    toast.error(error);
    return;
  }
  dispatch(updateRunnerData({ collectionUid, data: { filePath, columns, rowCount } }));
};

export const updateRunnerConfiguration
  = (collectionUid, selectedRequestItems, requestItemsOrder, delay) => (dispatch) => {
    dispatch(
      _updateRunnerConfiguration({
        collectionUid,
        selectedRequestItems,
        requestItemsOrder,
        delay
      })
    );
  };

/** Opens the runner with only these requests chosen, in this order. What was set or left there before is cleared. */
export const openRequestsInRunner = (collectionUid, uids) => (dispatch) => {
  dispatch(resetCollectionRunner({ collectionUid }));
  dispatch(_updateRunnerConfiguration({ collectionUid, selectedRequestItems: uids, requestItemsOrder: uids, isPreset: true }));
  dispatch(addTab({ uid: uuid(), collectionUid, type: 'collection-runner' }));
};

export const updateActiveConnectionsInStore = (activeConnectionIds) => (dispatch, getState) => {
  dispatch(updateActiveConnections(activeConnectionIds));
};

export const openCollectionSettings
  = (collectionUid, tabName = 'overview') =>
    (dispatch, getState) => {
      const state = getState();
      const collection = findCollectionByUid(state.collections.collections, collectionUid);

      return new Promise((resolve, reject) => {
        if (!collection) {
          return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
        }

        dispatch(updateSettingsSelectedTab({
          collectionUid: collection.uid,
          tab: tabName
        }));

        dispatch(addTab({
          uid: collection.uid,
          collectionUid: collection.uid,
          type: 'collection-settings'
        }));

        resolve();
      });
    };

export const saveDotEnvVariables = (collectionUid, variables, filename = '.env') => (dispatch, getState) => {
  const { ipcRenderer } = window;
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);

    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    ipcRenderer
      .invoke('renderer:save-dotenv-variables', collection.pathname, variables, filename)
      .then(resolve)
      .catch(reject);
  });
};

export const saveDotEnvRaw = (collectionUid, content, filename = '.env') => (dispatch, getState) => {
  const { ipcRenderer } = window;
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);

    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    ipcRenderer
      .invoke('renderer:save-dotenv-raw', collection.pathname, content, filename)
      .then(resolve)
      .catch(reject);
  });
};

export const createDotEnvFile = (collectionUid, filename = '.env') => (dispatch, getState) => {
  const { ipcRenderer } = window;
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);

    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    ipcRenderer
      .invoke('renderer:create-dotenv-file', collection.pathname, filename)
      .then(resolve)
      .catch(reject);
  });
};

export const deleteDotEnvFile = (collectionUid, filename = '.env') => (dispatch, getState) => {
  const { ipcRenderer } = window;
  return new Promise((resolve, reject) => {
    const state = getState();
    const collection = findCollectionByUid(state.collections.collections, collectionUid);

    if (!collection) {
      return reject(new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND')));
    }

    ipcRenderer
      .invoke('renderer:delete-dotenv-file', collection.pathname, filename)
      .then(resolve)
      .catch(reject);
  });
};

export const cloneGitRepository = (data) => (dispatch, getState) => {
  const { ipcRenderer } = window;
  return new Promise((resolve, reject) => {
    ipcRenderer
      .invoke('renderer:clone-git-repository', data)
      .then((res) => {
        console.log('clone done', res);
      })
      .then(resolve)
      .catch((err) => {
        toast.custom(<IpcErrorModal error={err?.message} />);
        reject();
      });
  });
};

export const fetchBranchesForRepositoryUrl = (url) => (dispatch, getState) => {
  const { ipcRenderer } = window;
  return ipcRenderer.invoke('renderer:list-remote-branches-for-url', { url });
};

export const scanForRoutejayFiles = (dir) => (dispatch, getState) => {
  const { ipcRenderer } = window;
  return new Promise((resolve, reject) => {
    ipcRenderer
      .invoke('renderer:scan-for-routejay-files', dir)
      .then(resolve)
      .catch((err) => {
        reject();
      });
  });
};

export const revealItemInSidebar = ({ collectionUid, itemUid, expandTarget = false }) => (dispatch, getState) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  if (!collection) {
    return true;
  }

  const item = findItemInCollection(collection, itemUid);
  if (!item) {
    return collection.mountStatus === 'mounted' && !collection.isLoading;
  }

  if (collection.collapsed) {
    dispatch(expandCollection(collection.uid));
  }

  const treePath = getTreePathFromCollectionToItem(collection, item);
  const nodes = expandTarget ? treePath : treePath.slice(0, -1);

  nodes.forEach((node) => {
    if (isCollectionItemCollapsed(node)) {
      dispatch(expandItem({ collectionUid, itemUid: node.uid }));
    }
  });

  return true;
};

export const revealTabInSidebar = (tabUid) => (dispatch, getState) => {
  const tab = getState().tabs.tabs.find((t) => t.uid === tabUid);
  if (!tab?.collectionUid) {
    return true;
  }

  const isExampleTab = tab.type === 'response-example';

  const isRevealSettled = dispatch(revealItemInSidebar({
    collectionUid: tab.collectionUid,
    itemUid: isExampleTab ? tab.itemUid : tab.uid,
    expandTarget: isExampleTab
  }));

  if (isRevealSettled) {
    dispatch(setSidebarRevealRequest({ uid: tabUid, requestedAt: Date.now() }));
  }

  return isRevealSettled;
};

/**
 * If the current active tab belongs to another workspace, focus a tab in the current workspace.
 */
export const ensureActiveTabInCurrentWorkspace = () => (dispatch, getState) => {
  const state = getState();
  const result = getTabToFocusForCurrentWorkspace(state);
  if (!result) {
    return; // Already in workspace, no active workspace, or unfixable (no workspace tabs and no scratch).
  }
  if (result.addOverviewFirst && result.scratchCollectionUid) {
    dispatch(addTab({
      uid: result.uid,
      collectionUid: result.scratchCollectionUid,
      type: 'workspaceOverview'
    }));
  }
  dispatch(focusTab({ uid: result.uid }));
};

/**
 * Close tabs and delete any transient request files from the filesystem.
 * This thunk wraps the closeTabs reducer to handle transient file cleanup automatically.
 * Also drops openapi-sync redux state (drift, storedSpec, tabUiState) for any
 * openapi-sync tab that's about to close — collected BEFORE the close so we can
 * still read the closing tabs' collectionUids from state.
 */
export const closeTabs = ({ tabUids }) => async (dispatch, getState) => {
  const { ipcRenderer } = window;
  const state = getState();
  const collections = state.collections.collections;
  const tempDirectories = state.collections.tempDirectories || {};

  // Find transient items and group by temp directory before closing tabs
  const transientByTempDir = {};
  each(tabUids, (tabUid) => {
    for (const collection of collections) {
      const item = findItemInCollection(collection, tabUid);
      if (item?.isTransient && item.pathname) {
        const tempDir = tempDirectories[collection.uid];
        if (tempDir) {
          if (!transientByTempDir[tempDir]) {
            transientByTempDir[tempDir] = [];
          }
          transientByTempDir[tempDir].push(item.pathname);
        }
        break;
      }
    }
  });

  const closingOpenApiSyncCollectionUids = (state.tabs?.tabs || [])
    .filter((t) => tabUids.includes(t.uid) && t.type === 'openapi-sync' && t.collectionUid)
    .map((t) => t.collectionUid);

  // Close the tabs first
  await dispatch(_closeTabs({ tabUids }));

  // Clear persisted scope AFTER unmount — otherwise useTrackScroll's cleanup flush
  // would rewrite scroll position to localStorage right after we cleared it.
  each(tabUids, (tabUid) => clearPersistedScope(tabUid));

  // After close, the reducer may have set active tab to one from another workspace. Ensure it belongs to this workspace: prefer any open in-workspace tab, then workspace overview if none.
  // Dispatch is synchronous; state is already updated by _closeTabs above.
  await dispatch(ensureActiveTabInCurrentWorkspace());

  // Drop openapi-sync per-collection state (drift, storedSpec, tabUiState) for any closed openapi-sync tabs.
  for (const collectionUid of closingOpenApiSyncCollectionUids) {
    dispatch(clearOpenApiSyncTabState({ collectionUid }));
  }

  // Delete transient files after tabs are closed
  for (const [tempDir, filePaths] of Object.entries(transientByTempDir)) {
    try {
      const results = await ipcRenderer.invoke('renderer:delete-transient-requests', filePaths, tempDir);
      if (results.errors?.length > 0) {
        console.error('Errors deleting transient files:', results.errors);
      }
    } catch (err) {
      console.error('Failed to delete transient request files:', err);
    }
  }
};

/**
 * Reopen last closed tab from the tabs slice stack and ensure active tab/workspace consistency.
 */
export const reopenClosedTab = ({ collectionUid } = {}) => async (dispatch) => {
  dispatch(reopenLastClosedTab({ collectionUid }));
  await dispatch(ensureActiveTabInCurrentWorkspace());
};

const waitForCollectionInStore = (getState, collectionUid, { timeoutMs = 15000, intervalMs = 50 } = {}) => {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const check = () => {
      const collection = findCollectionByUid(getState().collections.collections, collectionUid);
      if (collection) {
        return resolve(collection);
      }
      if (Date.now() - startedAt >= timeoutMs) {
        return reject(new Error(i18n.t('ERRORS.COLLECTION_DID_NOT_REOPEN_AFTER_MIGRATION')));
      }
      setTimeout(check, intervalMs);
    };
    check();
  });
};

export const migrateCollectionToYml = (collectionUid) => async (dispatch, getState) => {
  const { ipcRenderer } = window;
  const state = getState();

  if (state.collectionMigration.status === 'migrating' || state.collectionMigration.status === 'cancelling') {
    return;
  }

  const collection = findCollectionByUid(state.collections.collections, collectionUid);
  if (!collection) {
    throw new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND'));
  }
  const collectionPathname = collection.pathname;
  const { workspaces } = state;
  const activeWorkspace = workspaces.workspaces.find((w) => w.uid === workspaces.activeWorkspaceUid);
  const workspacePathname = activeWorkspace?.pathname || null;

  // The collection re-opens through the normal main:collection-opened flow, but that event
  // arrives before this thunk regains control and openCollectionEvent awaits nested IPC —
  // so poll for the collection to land in the store, then mount it (nothing else mounts a
  // freshly opened collection outside boot hydration and sidebar clicks).
  const remountReopenedCollection = async () => {
    const reopenedCollection = await waitForCollectionInStore(getState, collectionUid);
    await dispatch(mountCollection({
      collectionUid,
      collectionPathname: reopenedCollection.pathname,
      routejayConfig: reopenedCollection.routejayConfig,
      skipTabRestore: true,
      workspacePathname
    }));
  };

  dispatch(migrationStarted());
  dispatch(closeAllCollectionTabs({ collectionUid }));
  dispatch(ensureActiveTabInCurrentWorkspace());
  // Flush the snapshot while the collection is still in the store: its entry serializes
  // with the now-empty tab list, replacing any stale .bru tabs on disk for the active
  // workspace. Inactive workspace entries for a shared collection are remapped in main
  // (remapCollectionTabPaths) after the disk convert — force-flush alone cannot touch them.
  await flushSnapshotNow(getState);
  // Drop the collection from the store only — not from the workspace file — so it
  // disappears from the ui during migration and comes back on reopen.
  dispatch(_removeCollection({ collectionUid }));

  try {
    await ipcRenderer.invoke('renderer:migrate-collection-to-yml', collectionPathname, collectionUid);

    await remountReopenedCollection();
    // Freshly created collections start collapsed; expand it back like before migration
    const migratedCollection = findCollectionByUid(getState().collections.collections, collectionUid);
    if (migratedCollection?.collapsed) {
      dispatch(toggleCollection(collectionUid));
    }
    dispatch(updateSettingsSelectedTab({ collectionUid, tab: 'overview' }));
    dispatch(addTab({
      uid: collectionUid,
      collectionUid,
      type: 'collection-settings'
    }));
    toast.success(i18n.t('REDUX_STORE.COLLECTION_MIGRATED_TO_YML_FORMAT_SUCCESSFULLY'));
  } catch (err) {
    const wasCancelled = getState().collectionMigration.status === 'cancelling'
      || /migration cancelled/i.test(err?.message || '');
    if (wasCancelled) {
      toast(i18n.t('REDUX_STORE.MIGRATION_CANCELLED'));
    } else {
      toast.error(i18n.t('REDUX_STORE.MIGRATION_FAILED', { message: err?.message || i18n.t('COMMON.UNKNOWN_ERROR') }));
    }
    // Main restored the disk and re-opened the original collection; hold the locked
    // modal open until it is back in the store so the sidebar never sits empty.
    await remountReopenedCollection().catch(() => {
      toast.error(i18n.t('REDUX_STORE.COLLECTION_COULD_NOT_BE_REOPENED_AUTOMATICALLY'));
    });
    throw err;
  } finally {
    dispatch(migrationEnded());
  }
};

export const cancelMigrateCollectionToYml = (collectionUid) => (dispatch) => {
  const { ipcRenderer } = window;
  dispatch(migrationCancelRequested());
  return ipcRenderer.invoke('renderer:cancel-migrate-collection-to-yml', collectionUid);
};

/**
 * Saves a security probe that found something as a request in the collection's Security folder (created if
 * missing), with an assertion that fails until the server refuses it, and opens it. Rejects with the code of
 * `buildSecurityProbeRequest` when a saved copy could not repeat the probe.
 */
export const saveSecurityProbeRequest = ({ collectionUid, itemUid, mode, otherEnvironmentUid, credentialNames }) => async (dispatch, getState) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  const item = collection && findItemInCollection(collection, itemUid);
  if (!item) throw new Error(i18n.t('ERRORS.REQUEST_NOT_FOUND_2'));

  const built = buildSecurityProbeRequest({ item, collection, mode, otherEnvironmentUid, credentialNames });
  if (built.error) throw new Error(built.error);

  const folder = findSecurityFolder(collection);
  // The main process may create the folder under another name (`Security 1`) when one is taken on disk.
  const folderPathname = folder ? folder.pathname : (await dispatch(newFolder(SECURITY_FOLDER_NAME, SECURITY_FOLDER_NAME, collectionUid, null))).pathname;

  const filename = resolveRequestFilename(sanitizeName(built.name), collection.format);
  const itemToSave = refreshUidsInItem(transformRequestToSaveToFilesystem({
    uid: uuid(),
    type: item.type,
    name: built.name,
    seq: (folder?.items?.filter((child) => !isItemAFolder(child)).length ?? 0) + 1,
    request: built.request,
    settings: built.settings
  }));
  itemToSave.filename = filename;
  const validatedItem = await itemSchema.validate(itemToSave);
  const fullPathname = path.join(folderPathname, filename);
  const result = await window.ipcRenderer.invoke('renderer:new-request', fullPathname, validatedItem);
  dispatch(insertTaskIntoQueue({ uid: uuid(), type: 'OPEN_REQUEST', collectionUid, itemPathname: result?.pathname || fullPathname }));
};

/**
 * The local MCP server asked for the last failed request: answer with what the main process needs to write
 * its package (the same as «Copy for agent»), or with null when nothing failed. The main process redacts it.
 */
export const answerAgentServerLastFailure = (id) => async (dispatch, getState) => {
  const { collections, globalEnvironments } = getState();
  try {
    const found = findLastFailure(collections.collections);
    if (!found) return await callIpc('renderer:agent-server:answer', { id, answer: null });
    const answer = await collectAgentReportRequest({ ...await withServerLogs({ ...found, getState }), globalEnvironments });
    return await callIpc('renderer:agent-server:answer', { id, answer: { ...answer, requestId: found.item.uid } });
  } catch (error) {
    return callIpc('renderer:agent-server:answer', { id, error: 'Routejay could not collect the last failed request.' });
  }
};

// Only collections open in full: one not mounted or still loading has none or some of its requests, and what it lacks
// would look like a problem.
const collectionsOpenInFull = (getState) => getState().collections.collections
  .filter((collection) => collection.pathname && collection.mountStatus === 'mounted' && !collection.isLoading);

/** The local MCP server's `check_collections`: what each open collection has that will go wrong when it is sent. */
export const answerAgentServerCheck = (id) => async (dispatch, getState) => {
  try {
    const { globalEnvironments } = getState().globalEnvironments;
    const collections = collectionsOpenInFull(getState).map((collection) => ({
      name: collection.name,
      findings: findCollectionProblems(collection, globalEnvironments)
    }));
    return await callIpc('renderer:agent-server:answer', { id, answer: { collections } });
  } catch (error) {
    return callIpc('renderer:agent-server:answer', { id, error: 'Routejay could not check the collections.' });
  }
};

// What the agent gets of a request: where it is, its id, its method and the path of its saved URL. The rest of
// the URL (the host, which may be a written-out address, and the query, which may hold a key) stays in Routejay;
// the main process cleans what is sent (`services/agent-drift`).
const driftRequestForAgent = ({ uid, name, folders, method, url }) => ({ id: uid, name, folders, method, path: splitTypedUrl(url).path || '/' });

// Each open collection linked to a project whose routes Routejay could read, with what no longer agrees.
const readDrifts = async (getState) => {
  const open = collectionsOpenInFull(getState);
  // The projects are read side by side, as the first read of a large one takes a while.
  const projects = await Promise.all(open.map((collection) => callIpc('renderer:project-routes:get', { collectionPath: collection.pathname })));
  return open.flatMap(({ uid }, index) => {
    const project = projects[index];
    const collection = findCollectionByUid(getState().collections.collections, uid);
    if (!project?.projectPath || !project.spec || !collection) return [];
    return [{ collection, project, findings: findCodeDrift(project, collection.items, collection.root) }];
  });
};

/**
 * The local MCP server's `get_drift`: for each open collection linked to a project folder, where its saved
 * requests and the project's routes no longer agree. The routes come from the main process, which keeps what
 * it read from each project.
 */
export const answerAgentServerDrift = (id) => async (dispatch, getState) => {
  try {
    const collections = (await readDrifts(getState)).map(({ collection, project, findings }) => ({
      // Only for the main process, to find the linked project; the agent is not told it.
      collectionPath: collection.pathname,
      name: collection.name,
      projectFolder: project.projectPath.split(/[\\/]/).filter(Boolean).pop(),
      source: project.source,
      ...(project.specFile && { specFile: project.specFile }),
      ...(project.truncated && { truncated: true }),
      findings: findings.map(({ request, ...finding }) => ({ ...finding, ...(request && { request: driftRequestForAgent(request) }) }))
    }));
    return await callIpc('renderer:agent-server:answer', { id, answer: { collections } });
  } catch (error) {
    return callIpc('renderer:agent-server:answer', { id, error: 'Routejay could not compare the collections with their projects.' });
  }
};

/**
 * The local MCP server's `propose_missing_requests`: shows the collection's overview, where the user creates the requests
 * its project has routes for. The dialog that creates them is not opened from here: it takes the focus and Enter confirms
 * it, so a user who is typing would write files they have not looked at.
 */
export const answerAgentServerMissingRequests = (id, { collectionName } = {}) => async (dispatch, getState) => {
  const reply = (payload) => callIpc('renderer:agent-server:answer', { id, ...payload });
  try {
    // In File Mode the overview does not offer to create requests.
    const candidates = (await readDrifts(getState))
      .map(({ collection, findings }) => ({ collection, count: findings.filter(({ kind }) => kind === 'new-route').length }))
      .filter(({ collection, count }) => count > 0 && !collection.fileMode && (!collectionName || collection.name === collectionName));
    if (!candidates.length) {
      return await reply({ error: 'No open collection with that name, or none at all, lacks a request for a route of its linked project. get_drift lists the collections and their differences.' });
    }
    if (candidates.length > 1) return await reply({ answer: { options: candidates.map(({ collection }) => collection.name) } });

    const [{ collection, count }] = candidates;
    dispatch(addTab({ uid: collection.uid, collectionUid: collection.uid, type: 'collection-settings' }));
    dispatch(updateSettingsSelectedTab({ collectionUid: collection.uid, tab: 'overview' }));
    toast(i18n.t('AGENT_SERVER.REQUESTS_PROPOSED', { name: collection.name, count }), { duration: 10000 });
    return await reply({ answer: { collectionName: collection.name, count } });
  } catch (error) {
    return reply({ error: 'Routejay could not compare the collections with their projects.' });
  }
};

/**
 * The local MCP server's `get_request_journey`: where each variable of a request comes from, what to send before it and
 * who takes a value from its answer. Names only: whether a variable has a value is told, the value is not.
 */
export const answerAgentServerJourney = (id, { requestId } = {}) => async (dispatch, getState) => {
  const reply = (payload) => callIpc('renderer:agent-server:answer', { id, ...payload });
  try {
    const found = findNamedOrOnScreen(getState(), requestId);
    if (!found) return await reply({ error: requestId ? RERUN_ERRORS.notFound : NOT_ON_SCREEN });
    const { collection, item: { uid: itemUid } } = found;
    const requestOf = (uid) => {
      const item = findItemInCollection(collection, uid);
      const folders = getTreePathFromCollectionToItem(collection, item).filter(isItemAFolder).map(({ name }) => name);
      const { method, url } = (item.draft || item).request;
      return driftRequestForAgent({ uid, name: item.name, folders, method, url: url || '' });
    };
    const { origins, before, after } = threadOf(collection, itemUid);
    return await reply({
      answer: {
        request: requestOf(itemUid),
        uses: origins.map(({ name, from, giver, hasValue }) => ({ name, from, hasValue, ...(giver && { giver: requestOf(giver) }) })),
        before: before.map(requestOf),
        after: after.map(({ to, names }) => ({ request: requestOf(to), names }))
      }
    });
  } catch (error) {
    return reply({ error: 'Routejay could not work out where the request takes its values from.' });
  }
};

const SEND_POLL_MS = 100;
// Shorter than the main process's wait for this answer (RERUN_TIMEOUT_MS in ipc/agent-server.js), so the
// agent hears this reason and not that the window did not answer.
const SEND_WAIT_MS = 4.5 * 60 * 1000;

const findItemNow = (getState, collectionUid, itemUid) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  const item = collection && findItemInCollection(collection, itemUid);
  return item ? { collection, item } : null;
};

/** Saves everything of a collection that is changed and not on disk: its settings, folders, requests and environment. */
export const saveCollectionChanges = (collectionUid) => async (dispatch, getState) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  if (!collection) return;
  const saves = [];

  if (collection.environmentsDraft) {
    const { environmentUid, variables } = collection.environmentsDraft;
    if (findEnvironmentInCollection(collection, environmentUid) && variables) {
      saves.push(dispatch(saveEnvironment(variables, environmentUid, collectionUid)).catch((err) =>
        toast.error(isEnvironmentValidationError(err) ? err.message : i18n.t('COMMANDS.FAILED_TO_SAVE_ENVIRONMENT'))
      ));
    }
  }

  const items = flattenItems(collection.items);
  const requestDrafts = items
    .filter((item) => isItemARequest(item) && hasRequestChanges(item))
    .map((item) => ({ ...item, collectionUid }));
  const folderDrafts = items
    .filter((item) => item.type === 'folder' && item.draft)
    .map((folder) => ({ folderUid: folder.uid, collectionUid }));

  if (collection.draft) saves.push(dispatch(saveMultipleCollections([{ collectionUid }])));
  if (folderDrafts.length) saves.push(dispatch(saveMultipleFolders(folderDrafts)));
  if (requestDrafts.length) saves.push(dispatch(saveMultipleRequests(requestDrafts)));
  await Promise.allSettled(saves);
};

// The request the agent names or, when it names none, the one the user has on screen.
const findNamedOrOnScreen = ({ collections, tabs }, requestId) => findAgentRequest(collections.collections, requestId || tabs.activeTabUid);

const NOT_ON_SCREEN = 'The user has no HTTP or GraphQL request on screen in Routejay. Ask them to open it, or give its requestId.';

const RERUN_ERRORS = {
  notFound: 'Routejay has no open HTTP or GraphQL request with that id.',
  inFlight: 'The request is being sent already. Ask again when it has finished.',
  changed: 'The request, its folder or collection settings, or the environment changed since it was last sent from Routejay. '
    + 'Routejay only sends a request again as the user last sent it: ask the user to send it once from Routejay.',
  notSent: 'The user has not sent this request from Routejay since the app started. Routejay only sends a request again '
    + 'as the user last sent it: ask the user to send it once from Routejay.',
  closed: 'The request was closed or deleted in Routejay while it was being sent.',
  cancelled: 'The send was cancelled in Routejay.',
  replaced: 'The request was sent again from Routejay before this send finished.',
  failed: 'Routejay could not send the request.',
  production: 'The active environment is marked as production in Routejay, and this request can change data there. Routejay only lets '
    + 'an agent read in production: ask the user to send it.',
  slow: 'The request did not finish in time.'
};

/** Whether what is sent from a collection now goes to an environment marked as production, its own or a global one. */
const isSendingToProduction = ({ app, globalEnvironments }, collection) => {
  const marks = app.productionMarks;
  return hasProductionGlobal(marks, getGlobalEnvironmentUids(globalEnvironments)) || isProductionEnvironment({
    marks,
    folder: collection.pathname,
    environments: collection.environments,
    environment: findEnvironmentInCollection(collection, collection.activeEnvironmentUid)
  });
};

const writesInProduction = (state, collection, item) => {
  const { method, body } = (item.draft || item).request;
  return isSendingToProduction(state, collection) && mayChangeData({ method, isGraphql: item.type === 'graphql-request', data: body?.graphql });
};

/**
 * The local MCP server's `rerun_request`: sends a request again as the user last sent it (the last failed one
 * when the agent names none), opens it on screen, waits for the response and its server log lines, says on
 * screen how the response changed and answers with the package of the new send and the outcome before it.
 */
export const answerAgentServerRerun = (id, { requestId } = {}) => async (dispatch, getState) => {
  const reply = (payload) => callIpc('renderer:agent-server:answer', { id, ...payload });
  const refuse = (reason) => reply({ error: RERUN_ERRORS[reason] });
  try {
    const { collections, globalEnvironments } = getState();
    const found = requestId ? findAgentRequest(collections.collections, requestId) : findLastFailure(collections.collections);
    if (!found) return await (requestId ? refuse('notFound') : reply({ answer: null }));

    const { collection, item } = found;
    if (['queued', 'sending'].includes(item.requestState)) return await refuse('inFlight');
    if (!item.sentFingerprint) return await refuse('notSent');
    const globalVariables = getGlobalEnvironmentVariables(globalEnvironments);
    if (item.sentFingerprint !== sendFingerprint(collection, item, globalVariables)) return await refuse('changed');

    // The main process refuses too, whatever the scripts do; here the agent gets the reason at once.
    if (writesInProduction(getState(), collection, item)) return await refuse('production');

    const previousResponse = item.response;
    const previousRequestUid = item.requestUid;
    dispatch(addTab({ uid: item.uid, collectionUid: collection.uid, requestPaneTab: getDefaultRequestPaneTab(item) }));

    // sendRequest resolves with the response, early when the user cancels a prompt, and not at all when the send
    // fails; the request's own state says when it is over.
    let settled = false;
    let sendError = null;
    dispatch(sendRequest(item, collection.uid, { byAgent: true }))
      .catch((error) => {
        sendError = error;
      })
      .finally(() => {
        settled = true;
      });

    const deadline = Date.now() + SEND_WAIT_MS;
    let ownUid = null;
    for (;;) {
      const current = findItemNow(getState, collection.uid, item.uid);
      if (!current) return await refuse('closed');
      const { requestUid } = current.item;
      if (!ownUid && requestUid && requestUid !== previousRequestUid) ownUid = requestUid;
      const progress = sendProgress(current.item, ownUid);
      if (progress === 'cancelled' || progress === 'replaced') return await refuse(progress);
      if (progress === 'done') {
        const after = current.item;
        const notify = isFailure(after.response) ? toast.error : toast.success;
        notify(i18n.t('AGENT_SERVER.RERUN_DONE', {
          name: after.name,
          before: responseOutcome(previousResponse, i18n.t),
          after: responseOutcome(after.response, i18n.t)
        }));
        const report = await collectAgentReportRequest({ collection: current.collection, item: after, globalEnvironments });
        return await reply({
          answer: {
            ...report,
            input: { ...report.input, previousResponse: previousResponse && pick(previousResponse, ['status', 'statusText', 'error']) },
            requestId: after.uid
          }
        });
      }
      if (settled && !ownUid) return await refuse(sendError ? 'failed' : 'cancelled');
      if (Date.now() > deadline) return await refuse('slow');
      await new Promise((resolve) => setTimeout(resolve, SEND_POLL_MS));
    }
  } catch (error) {
    return reply({ error: 'Routejay could not send the request again.' });
  }
};

// Why an agent's change cannot go in a request now, or null: each of these would mix it with something the user has
// not looked at, or save it unseen.
const proposalObstacle = ({ app }, item) => {
  if (app.preferences?.autoSave?.enabled) {
    return 'The user has autosave on in Routejay, which would save the change before they review it. Ask them to make it, or to turn autosave off.';
  }
  if (item.draft) return 'The user has unsaved changes in this request. Ask them to save or discard them first.';
  return ['queued', 'sending'].includes(item.requestState) ? RERUN_ERRORS.inFlight : null;
};

/**
 * The local MCP server's `propose_request_change`: puts the agent's change in the request's unsaved changes,
 * opens the request and says so on screen. The user reviews it and saves it, or discards it; nothing is
 * saved or sent here. `change` was checked in the main process.
 */
export const answerAgentServerProposal = (id, { requestId, summary, change } = {}) => async (dispatch, getState) => {
  const reply = (payload) => callIpc('renderer:agent-server:answer', { id, ...payload });
  try {
    const found = findAgentRequest(getState().collections.collections, requestId);
    if (!found) return await reply({ error: RERUN_ERRORS.notFound });
    const { collection, item } = found;
    const obstacle = proposalObstacle(getState(), item);
    if (obstacle) return await reply({ error: obstacle });
    const isGraphql = item.type === 'graphql-request';
    if (isGraphql && change.body) return await reply({ error: 'This is a GraphQL request: propose its query or variables with graphql, not body.' });
    if (!isGraphql && change.graphql) return await reply({ error: 'This is an HTTP request: propose its body with body, not graphql.' });

    dispatch(agentChangeProposed({ collectionUid: collection.uid, itemUid: item.uid, change }));
    // A fixed tab: a preview tab would be replaced by the next click, leaving the change out of sight.
    dispatch(addTab({ uid: item.uid, collectionUid: collection.uid, requestPaneTab: getDefaultRequestPaneTab(item), preview: false }));
    toast(i18n.t('AGENT_SERVER.PROPOSAL_APPLIED', { name: item.name, summary }), { duration: 10000 });
    return await reply({ answer: { requestName: item.name } });
  } catch (error) {
    return reply({ error: 'Routejay could not put the change in the request.' });
  }
};

/**
 * The local MCP server's `propose_response_test`: «This is right» on the response the app already has. The test goes in
 * the request's unsaved changes, for the user to review; nothing is sent or saved. With a single answer to look at,
 * its values are only written when the agent asks for them, and never one that looks secret. The agent gets the names
 * of the fields, not their values.
 */
export const answerAgentServerResponseTest = (id, { requestId, checkValues } = {}) => async (dispatch, getState) => {
  const reply = (payload) => callIpc('renderer:agent-server:answer', { id, ...payload });
  try {
    const { globalEnvironments } = getState();
    const found = findNamedOrOnScreen(getState(), requestId);
    if (!found) return await reply({ error: requestId ? RERUN_ERRORS.notFound : NOT_ON_SCREEN });
    const { collection, item } = found;
    const obstacle = proposalObstacle(getState(), item);
    if (obstacle) return await reply({ error: obstacle });
    const { response } = item;
    if (!response || !item.sentFingerprint) {
      return await reply({ error: 'Routejay has no response of this request. Ask the user to send it, or use rerun_request.' });
    }
    if (isFailure(response) || typeof response.status !== 'number') {
      return await reply({ error: 'The last response of this request is a failure, so it cannot be the one a test expects.' });
    }
    if (response.stream) return await reply({ error: 'The response is a stream, and Routejay cannot make a test of it.' });
    if (item.sentFingerprint !== sendFingerprint(collection, item, getGlobalEnvironmentVariables(globalEnvironments))) {
      return await reply({ error: 'The request, its settings or the environment changed since that response. Ask the user to send it again.' });
    }

    const check = describeCheck({ answers: [response], withValues: checkValues === true, secretValues: secretValuesOf({ collection, globalEnvironments }) });
    const isReplacement = hasCheck(item.request.tests);
    const tests = withCheck(item.request.tests, checkCode(check, i18n.t('RESPONSE_CHECK.TEST_NAME')));
    dispatch(updateRequestTests({ tests, itemUid: item.uid, collectionUid: collection.uid }));
    dispatch(addTab({ uid: item.uid, collectionUid: collection.uid, requestPaneTab: 'tests', preview: false }));
    // addTab leaves a tab that is already open on the section it had.
    dispatch(updateRequestPaneTab({ uid: item.uid, requestPaneTab: 'tests' }));
    toast(i18n.t('AGENT_SERVER.TEST_PROPOSED', { name: item.name }), { duration: 10000 });
    return await reply({
      answer: {
        requestId: item.uid,
        requestName: item.name,
        status: check.status,
        checksBody: Boolean(check.schema) || check.text !== undefined,
        isReplacement,
        valueFields: checkValues === true ? check.values.filter(({ chosen }) => chosen).map(({ path }) => path) : []
      }
    });
  } catch (error) {
    return reply({ error: 'Routejay could not make a test of the response.' });
  }
};

/**
 * Puts a fix for a difference with the project's routes (`proposeDriftFix`) in the request's unsaved changes.
 * Nothing is saved here: the user saves the request, or autosave does if it is on.
 */
export const applyDriftFix = (collectionUid, itemUid, fix) => (dispatch, getState) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  const item = collection && findItemInCollection(collection, itemUid);
  if (!item || !fix) return false;
  dispatch(driftFixApplied({ collectionUid, itemUid, ...requestWithFix(item, fix) }));
  return true;
};

/**
 * Writes the requests chosen from `proposeRequests` to the collection, with the folders they need. Nothing is sent
 * and no tab is opened. They are written one after another, so each takes the next place in its folder; one that
 * cannot be written does not stop the rest. Returns how many were created and the names of those that were not.
 */
export const createRequestsFromCode = (collectionUid, server, requests) => async (dispatch, getState) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  if (!collection) throw new Error(i18n.t('ERRORS.COLLECTION_NOT_FOUND'));
  const { ipcRenderer } = window;
  const countItems = (items) => filter(items, (i) => isItemAFolder(i) || isItemARequest(i)).length;

  const places = new Map([['', { pathname: collection.pathname, count: countItems(collection.items) }]]);
  filter(collection.items, isItemAFolder).forEach((folder) => {
    if (!places.has(folder.name)) places.set(folder.name, { pathname: folder.pathname, count: countItems(folder.items) });
  });
  const placeOf = async (folder) => {
    if (!places.has(folder)) {
      const root = places.get('');
      const { pathname } = await ipcRenderer.invoke('renderer:new-folder', {
        pathname: path.join(collection.pathname, sanitizeName(folder)),
        folderData: { meta: { name: folder, seq: root.count + 1 }, request: { auth: { mode: 'inherit' } } },
        format: collection.format
      });
      root.count++;
      places.set(folder, { pathname, count: 0 });
    }
    return places.get(folder);
  };

  const failed = [];
  for (const { name, filename, folder, request } of requests) {
    try {
      const place = await placeOf(folder);
      const { path: requestPath, body, ...rest } = request;
      const resolvedFilename = resolveRequestFilename(filename, collection.format);
      await ipcRenderer.invoke('renderer:new-request', path.join(place.pathname, resolvedFilename), {
        uid: uuid(),
        type: 'http-request',
        name,
        filename: resolvedFilename,
        seq: place.count + 1,
        request: {
          ...rest,
          url: `${server}${requestPath}`,
          body: body ?? { mode: 'none', json: null, text: null, xml: null, sparql: null, multipartForm: [], formUrlEncoded: [], file: [] },
          vars: { req: [], res: [] },
          assertions: []
        },
        settings: cloneDeep(DEFAULT_HTTP_ITEM_SETTINGS)
      });
      place.count++;
    } catch (error) {
      failed.push(name);
    }
  }
  return { created: requests.length - failed.length, failed };
};

/**
 * Sends a request the user has just fixed, to check the fix, and shows the answer against the one it gave
 * before. With no earlier answer to compare, an answer
 * that streams, or a send that is cancelled or fails, the response pane stays as it is.
 */
export const verifyDriftFix = (collectionUid, itemUid) => async (dispatch, getState) => {
  const sends = () => listComparableSends(findCollectionByUid(getState().collections.collections, collectionUid)?.timeline, itemUid);
  const found = findItemNow(getState, collectionUid, itemUid);
  if (!found) return;
  const lastSend = sends()[0];
  try {
    await dispatch(sendRequest(found.item, collectionUid));
  } catch (error) {
    toast.error(error?.message || i18n.t('CODE_DRIFT.SEND_FAILED'));
    return;
  }
  const [newSend] = sends();
  // The Timeline keeps no body of an answer that streams, and the user wants to see it arrive.
  if (lastSend && newSend && newSend.requestUid !== lastSend.requestUid && !newSend.response.stream) {
    dispatch(updateResponsePaneTab({ uid: itemUid, responsePaneTab: 'compare' }));
  }
};

/**
 * Joins the requests of the connections the user accepted, as unsaved changes. Gives the uids of the requests it changed.
 */
export const connectRequests = (collectionUid, connections) => (dispatch, getState) => {
  const collection = findCollectionByUid(getState().collections.collections, collectionUid);
  if (!collection) return [];
  const { requests, values } = changesToConnect(collection, connections);
  dispatch(connectionsApplied({ collectionUid, requests, values }));
  return Object.keys(requests);
};
