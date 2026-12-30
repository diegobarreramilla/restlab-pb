import { useSyncExternalStore } from 'react';

/**
 * The newest commit of each route file a collection's linked project has, as the main process reads it with
 * git (`renderer:project-routes:last-commits`). `round` is how many times the caller has opened the list:
 * git is asked again on each opening, since a commit or a pull does not touch the files the project watcher
 * follows, and again when the main process says the project changed. The commits shown stay until the new
 * answer arrives, and an answer to an older question is dropped. `{}` until the first answer.
 */

const EMPTY = {};
// collectionPath -> { asked: key of the latest question, commits: the latest answer }
const entries = new Map();
const subscribers = new Set();
let isListening = false;

const notify = () => subscribers.forEach((subscriber) => subscriber());

const ask = (collectionPath, key, files) => {
  const entry = entries.get(collectionPath) || { commits: EMPTY };
  entries.set(collectionPath, { ...entry, asked: key });
  window.ipcRenderer
    .invoke('renderer:project-routes:last-commits', { collectionPath, files })
    .catch(() => EMPTY)
    .then((commits) => {
      const current = entries.get(collectionPath);
      if (current?.asked !== key) return;
      entries.set(collectionPath, { asked: key, commits: commits && typeof commits === 'object' ? commits : EMPTY });
      notify();
    });
};

const subscribe = (subscriber) => {
  if (!isListening && window.ipcRenderer) {
    isListening = true;
    window.ipcRenderer.on('main:project-routes-changed', ({ collectionPath }) => {
      const entry = entries.get(collectionPath);
      if (!entry) return;
      entries.set(collectionPath, { commits: entry.commits });
      notify();
    });
  }
  subscribers.add(subscriber);
  return () => subscribers.delete(subscriber);
};

const useRouteCommits = (collectionPath, files, round = 0) => {
  const key = [round, ...files].join('\n');
  return useSyncExternalStore(subscribe, () => {
    if (!collectionPath || !files.length || !window.ipcRenderer) return EMPTY;
    // Asked here, once per question, because the question exists only while rendering: the files on screen.
    if (entries.get(collectionPath)?.asked !== key) ask(collectionPath, key, files);
    return entries.get(collectionPath).commits;
  });
};

export default useRouteCommits;
