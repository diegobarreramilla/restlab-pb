import { useSyncExternalStore } from 'react';
import i18n from 'src/i18n';

/**
 * The routes of the backend project a collection is linked to, as the main process reads them from the
 * project folder. Every component asking about the same collection shares one answer, which is asked for
 * again when the main process says the project changed.
 */

// collection path -> the last answer; absent while it has not arrived yet
const answers = new Map();
const asked = new Set();
const subscribers = new Set();
let isListening = false;

const notify = () => subscribers.forEach((subscriber) => subscriber());

const ask = (collectionPath) => {
  asked.add(collectionPath);
  window.ipcRenderer
    .invoke('renderer:project-routes:get', { collectionPath })
    .then((answer) => {
      answers.set(collectionPath, answer);
      notify();
    })
    .catch(() => {
      answers.set(collectionPath, { projectPath: null });
      notify();
    });
};

const subscribe = (subscriber) => {
  if (!isListening && window.ipcRenderer) {
    isListening = true;
    window.ipcRenderer.on('main:project-routes-changed', ({ collectionPath }) => {
      if (asked.has(collectionPath)) ask(collectionPath);
    });
  }
  subscribers.add(subscriber);
  return () => subscribers.delete(subscriber);
};

/** What there is to connect in a folder before linking it: its backends and the addresses its files name. */
export const inspectProject = (projectPath) => window.ipcRenderer.invoke('renderer:project-routes:inspect', { projectPath });

/** Links a collection to a project folder, or unlinks it with `null`, and resolves to what was read. */
export const linkProject = async (collectionPath, projectPath) => {
  await window.ipcRenderer.invoke('renderer:project-routes:link', { collectionPath, projectPath });
  const answer = await window.ipcRenderer.invoke('renderer:project-routes:get', { collectionPath });
  answers.set(collectionPath, answer);
  notify();
  return answer;
};

/** Asks the project's server for its description. Resolves to `{ url }` or `{ error }`; the routes follow by themselves. */
export const readServerDescription = ({ uid, pathname }, baseUrl) =>
  window.ipcRenderer.invoke('renderer:project-routes:read-server', { collectionPath: pathname, collectionUid: uid, baseUrl });

export const forgetServerDescription = ({ pathname }) =>
  window.ipcRenderer.invoke('renderer:project-routes:forget-server', { collectionPath: pathname });

/** What to tell the user after a folder was read. */
export const describeProjectRead = ({ projectPath, routeCount }) => {
  const folder = projectPath.split(/[\\/]/).filter(Boolean).pop();
  if (!routeCount) return i18n.t('PROJECT_ROUTES.READ_NONE', { folder });
  return i18n.t('PROJECT_ROUTES.READ_FOUND', { count: routeCount, folder });
};

/** `undefined` until the first answer arrives; then `{ projectPath: null }` or what was read from the project. */
const useProjectRoutes = (collection) => {
  const collectionPath = collection.pathname;
  return useSyncExternalStore(subscribe, () => {
    if (collectionPath && window.ipcRenderer && !asked.has(collectionPath)) ask(collectionPath);
    return answers.get(collectionPath);
  });
};

export default useProjectRoutes;
