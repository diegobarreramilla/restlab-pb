/**
 * Unsaved drafts middleware
 *
 * Keeps the unsaved changes of requests on disk so they survive the app closing unexpectedly, and puts
 * them back when their requests are loaded again. A draft the user saves or discards is forgotten.
 */

import toast from 'react-hot-toast';
import { createAction } from '@reduxjs/toolkit';
import path from 'utils/common/path';
import { uuid } from 'utils/common';
import { findItemInCollectionByPathname } from 'utils/collections';
import { collectUnsavedDrafts, planDraftRestore, planTransientRestore } from 'utils/unsaved-drafts';
import { restoreRequestDraft } from '../../slices/collections';
import { insertTaskIntoQueue } from '../../slices/app';

/** The user chose not to save while quitting: nothing that is open now comes back next time. */
export const discardUnsavedDrafts = createAction('unsavedDrafts/discard');

const { ipcRenderer } = window;

const DEBOUNCE_MS = 1000;
// Saving or discarding is the user's decision about a draft, so it reaches the disk before anything else
// can happen, such as the app quitting right after "Don't save".
const WRITE_AT_ONCE = new Set(['collections/saveRequest', 'collections/deleteRequestDraft']);

export const createUnsavedDraftsMiddleware = ({ ipc = ipcRenderer, notify = (message) => toast.success(message) } = {}) => {
  // Drafts kept from the previous run whose requests are not loaded yet; null until they have been read.
  let pending = null;
  let lastWritten = null;
  let timer = null;
  let restoredCount = 0;
  let discarded = false;
  // Never-saved requests being created again: the old key of each, until its new file shows up.
  const recreating = new Map();

  const write = (getState) => {
    timer = null;
    const state = getState();
    const open = discarded ? {} : collectUnsavedDrafts(state.collections.collections, { workspaces: state.workspaces?.workspaces });
    const drafts = { ...pending, ...open };
    const serialized = JSON.stringify(drafts);
    if (serialized === lastWritten) return;
    lastWritten = serialized;
    ipc.invoke('renderer:unsaved-drafts:save', drafts).catch(() => {});
  };

  const announce = () => {
    if (Object.keys(pending).length || restoredCount === 0) return;
    notify(restoredCount === 1 ? 'Recovered the unsaved changes of 1 request' : `Recovered the unsaved changes of ${restoredCount} requests`);
    restoredCount = 0;
  };

  // A never-saved request is written again into the temporary folder of its collection and opened in a
  // tab. Its kept copy is only let go once the new file is there, so a crash in between loses nothing.
  const recreateTransient = ({ dispatch, getState }) => {
    const state = getState();
    const { collections, tempDirectories } = state.collections;

    for (const [key, pathname] of recreating) {
      if (pathname && collections.some((collection) => findItemInCollectionByPathname(collection, pathname))) {
        recreating.delete(key);
        delete pending[key];
        restoredCount += 1;
      }
    }

    const plans = planTransientRestore(pending, { collections, tempDirectories, workspaces: state.workspaces?.workspaces });
    for (const { key, collectionUid, directory, item } of plans) {
      if (recreating.has(key)) continue;
      recreating.set(key, '');
      ipc
        .invoke('renderer:new-request', path.join(directory, item.filename), { ...item, uid: uuid(), isTransient: true, seq: 1 })
        .then((result) => {
          const pathname = result?.pathname || path.join(directory, item.filename);
          recreating.set(key, pathname);
          dispatch(insertTaskIntoQueue({ uid: uuid(), type: 'OPEN_REQUEST', collectionUid, itemPathname: pathname, preview: false }));
        })
        .catch(() => {
          // It cannot be created again (for instance its name is no longer valid): let it go.
          recreating.delete(key);
          delete pending[key];
        });
    }
  };

  const restore = (store) => {
    const { dispatch, getState } = store;
    recreateTransient(store);

    const { restores, settled } = planDraftRestore(pending, getState().collections.collections);
    settled.forEach((pathname) => delete pending[pathname]);
    restores.forEach((payload) => dispatch(restoreRequestDraft(payload)));
    restoredCount += restores.length;

    announce();
  };

  return (store) => {
    ipc
      ?.invoke('renderer:unsaved-drafts:get')
      .then((kept) => {
        pending = kept && typeof kept === 'object' ? { ...kept } : {};
        lastWritten = JSON.stringify(pending);
        restore(store);
      })
      .catch(() => {
        pending = {};
      });

    return (next) => (action) => {
      const result = next(action);
      if (discardUnsavedDrafts.match(action) && pending !== null) {
        discarded = true;
        clearTimeout(timer);
        write(store.getState);
        return result;
      }
      if (pending === null || typeof action?.type !== 'string' || !/^(collections|workspaces)\//.test(action.type)) {
        return result;
      }

      restore(store);

      if (WRITE_AT_ONCE.has(action.type)) {
        clearTimeout(timer);
        write(store.getState);
      } else {
        clearTimeout(timer);
        timer = setTimeout(() => write(store.getState), DEBOUNCE_MS);
      }
      return result;
    };
  };
};

export const unsavedDraftsMiddleware = createUnsavedDraftsMiddleware();
