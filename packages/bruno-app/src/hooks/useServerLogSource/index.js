import { useSyncExternalStore } from 'react';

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
  window.ipcRenderer
    .invoke('renderer:server-logs:get-source', { collectionPath })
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

/** Saves the source of a collection, or removes it with `null`. Rejects when the main process refuses it. */
export const setServerLogSource = async (collectionPath, source) => {
  const saved = await window.ipcRenderer.invoke('renderer:server-logs:set-source', { collectionPath, source });
  answers.set(collectionPath, saved || null);
  notify();
  return saved;
};

/** The containers Docker is running now, or the reason it could not say. */
export const listDockerContainers = () => window.ipcRenderer.invoke('renderer:server-logs:list-containers');

/** `undefined` until the first answer arrives; then the collection's source or `null`. */
const useServerLogSource = (collection) => {
  const collectionPath = collection?.pathname;
  return useSyncExternalStore(subscribe, () => {
    if (collectionPath && window.ipcRenderer && !asked.has(collectionPath)) ask(collectionPath);
    return answers.get(collectionPath);
  });
};

export default useServerLogSource;
