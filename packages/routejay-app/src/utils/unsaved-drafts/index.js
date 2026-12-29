import isEqual from 'lodash/isEqual';
import { flattenItems, isItemARequest } from 'utils/collections';

/**
 * Unsaved changes of requests, in the shape kept on disk so they survive the app closing unexpectedly:
 * the path of each request file mapped to its saved version (`base`) and its edited version (`draft`).
 */

// Entries get a new uid every time a file is loaded, so two versions are compared without them.
const withoutUids = (value) => {
  if (Array.isArray(value)) return value.map(withoutUids);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'uid').map(([key, entry]) => [key, withoutUids(entry)]));
  }
  return value;
};

const isLoadedRequest = (item) => isItemARequest(item) && !item.partial && !item.loading && !item.isTransient && item.pathname && item.request;

const isTransientRequest = (item) => isItemARequest(item) && item.isTransient && !item.partial && !item.loading && item.pathname && item.request;

// A request that was never saved lives in a temporary folder that does not outlive the app, so the whole
// request is kept, with the place it belongs to: a collection, or the scratch space of a workspace.
const transientEntry = (item, collection, scratchWorkspaces) => {
  const request = item.draft?.request || item.request;
  // An untouched blank request is not worth bringing back.
  if (!item.draft && !request.url) return null;
  const scratchOf = scratchWorkspaces[collection.uid];
  if (!scratchOf && !collection.pathname) return null;
  return {
    transient: {
      ...(scratchOf ? { scratchOf } : { collectionPathname: collection.pathname }),
      item: {
        type: item.type,
        name: item.name,
        filename: item.filename || item.name,
        request: withoutUids(request),
        ...(item.draft?.settings || item.settings ? { settings: item.draft?.settings || item.settings } : {})
      }
    }
  };
};

const scratchWorkspacesOf = (workspaces) =>
  Object.fromEntries((workspaces || []).filter((w) => w.scratchCollectionUid && w.pathname).map((w) => [w.scratchCollectionUid, w.pathname]));

/** Every request with unsaved changes in the open collections, and every request that was never saved. */
export const collectUnsavedDrafts = (collections, { workspaces } = {}) => {
  const drafts = {};
  const scratchWorkspaces = scratchWorkspacesOf(workspaces);
  for (const collection of collections || []) {
    for (const item of flattenItems(collection.items)) {
      if (isTransientRequest(item)) {
        const entry = transientEntry(item, collection, scratchWorkspaces);
        if (entry) drafts[item.pathname] = entry;
        continue;
      }
      if (!isLoadedRequest(item) || !item.draft?.request) continue;
      drafts[item.pathname] = {
        base: withoutUids(item.request),
        draft: { request: item.draft.request, ...(item.draft.settings ? { settings: item.draft.settings } : {}) }
      };
    }
  }
  return drafts;
};

/**
 * Decides what to do with the drafts kept from a previous run, for the requests that are loaded by now.
 * A draft goes back onto its request only if the file still holds the version the draft was made from;
 * otherwise the file changed in the meantime and the draft is dropped instead of overwriting it later.
 * Entries whose request is not loaded yet are left pending.
 */
export const planDraftRestore = (pending, collections) => {
  const restores = [];
  const settled = [];
  if (!Object.keys(pending).length) return { restores, settled };

  for (const collection of collections || []) {
    for (const item of flattenItems(collection.items)) {
      const kept = item.pathname ? pending[item.pathname] : null;
      if (!kept || kept.transient || !isLoadedRequest(item)) continue;

      settled.push(item.pathname);
      if (!item.draft && isEqual(withoutUids(item.request), kept.base)) {
        restores.push({ collectionUid: collection.uid, itemUid: item.uid, draft: kept.draft });
      }
    }
  }
  return { restores, settled };
};

/**
 * The never-saved requests kept from a previous run whose home is open by now, each with the temporary
 * folder to create it in again. The rest stay pending until their collection or workspace is opened.
 */
export const planTransientRestore = (pending, { collections, tempDirectories, workspaces } = {}) => {
  const plans = [];
  for (const [key, kept] of Object.entries(pending)) {
    if (!kept.transient) continue;
    const { collectionPathname, scratchOf, item } = kept.transient;

    const scratchUid = scratchOf ? (workspaces || []).find((w) => w.pathname === scratchOf)?.scratchCollectionUid : null;
    const collection = (collections || []).find((c) => (scratchOf ? c.uid === scratchUid : c.pathname === collectionPathname));
    const directory = collection ? tempDirectories?.[collection.uid] : null;
    if (!collection || !directory || collection.mountStatus !== 'mounted') continue;

    plans.push({ key, collectionUid: collection.uid, directory, item });
  }
  return plans;
};
