import { findCollectionByUid, findItemInCollection } from 'utils/collections';

// Collecting ends by itself about a second after the response; this only keeps a stuck one from holding the report.
const MAX_WAIT_MS = 5000;
const POLL_MS = 50;

/**
 * The request and its collection once the server's log lines for its last send are in, so a report asked for
 * right after a failure does not go without them. Everything else is returned at once, as it was given.
 */
export const withServerLogs = async ({ item, collection, getState, maxWait = MAX_WAIT_MS }) => {
  const deadline = Date.now() + maxWait;
  let latest = { item, collection };

  while (latest.item.serverLogs?.status === 'collecting' && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    const currentCollection = findCollectionByUid(getState().collections.collections, collection.uid);
    const currentItem = currentCollection && findItemInCollection(currentCollection, item.uid);
    // Closed, deleted or sent again: the report stays about the send it was asked for.
    if (!currentItem || currentItem.requestUid !== item.requestUid) break;
    latest = { item: currentItem, collection: currentCollection };
  }

  return latest;
};
