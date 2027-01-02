import { useCallback, useSyncExternalStore } from 'react';
import toast from 'react-hot-toast';
import { callIpc } from 'utils/common/ipc';
import i18n from 'src/i18n';

/**
 * Where a collection's server writes its logs, as the main process keeps it. Every component asking about
 * the same collection shares one answer, so choosing a source in the collection overview shows the Server
 * tab of an open response at once.
 */

// collection path -> the source, or null; absent while the answer has not arrived yet
const answers = new Map();
const asked = new Set();
const subscribers = new Set();

const notify = () => subscribers.forEach((subscriber) => subscriber());

const ask = (collectionPath) => {
  asked.add(collectionPath);
  callIpc('renderer:server-logs:get-source', { collectionPath })
    .catch(() => null)
    .then((source) => {
      answers.set(collectionPath, source || null);
      notify();
    });
};

const subscribe = (subscriber) => {
  subscribers.add(subscriber);
  return () => subscribers.delete(subscriber);
};

const keep = (collectionPath, source) => {
  answers.set(collectionPath, source || null);
  notify();
  return source;
};

/** Saves the source of a collection, or removes it with `null`. Rejects when the main process refuses it. */
export const setServerLogSource = async (collectionPath, source) =>
  keep(collectionPath, await callIpc('renderer:server-logs:set-source', { collectionPath, source }));

/** Lets the user pick a log file in the main process's own dialog; cancelling keeps the current source. */
export const chooseServerLogFile = async (collectionPath, requestIdHeader) =>
  keep(collectionPath, await callIpc('renderer:server-logs:choose-file', { collectionPath, requestIdHeader }));

/** The containers Docker is running now, or the reason it could not say. */
export const listDockerContainers = () => callIpc('renderer:server-logs:list-containers');

const DESCRIPTIONS = {
  docker: ({ container }, t) => t('SERVER_LOGS.SOURCE_DOCKER', { container }),
  file: ({ path }, t) => t('SERVER_LOGS.SOURCE_FILE', { file: path.split(/[\\/]/).filter(Boolean).pop() })
};

/** "container api" or "file api.log", in the interface language. */
export const describeServerLogSource = (source, t) => DESCRIPTIONS[source.type](source, t);

/**
 * Opens a code location the server reported, inside the project linked to the collection, in the system's
 * program for it, or in its folder when that program could run it. Says so when the file is not in the project.
 */
export const openServerLogLocation = async (collection, location) => {
  const isOpened = await callIpc('renderer:server-logs:open-location', { collectionPath: collection.pathname, reportedPath: location.path }).catch(() => null);
  if (isOpened === false) toast(i18n.t('SERVER_LOGS.LINK_PROJECT_TO_OPEN'));
};

/** `undefined` until the first answer arrives; then the collection's source or `null`. */
const useServerLogSource = (collection) => {
  const collectionPath = collection?.pathname;
  // Asking happens on subscribe, after React commits, so reading the snapshot stays free of side effects.
  const subscribeToPath = useCallback((subscriber) => {
    if (collectionPath && !asked.has(collectionPath)) ask(collectionPath);
    return subscribe(subscriber);
  }, [collectionPath]);
  return useSyncExternalStore(subscribeToPath, () => answers.get(collectionPath));
};

export default useServerLogSource;
