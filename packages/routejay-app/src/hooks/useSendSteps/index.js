import { useState } from 'react';
import { useDispatch, useStore } from 'react-redux';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { sendRequest } from 'providers/ReduxStore/slices/collections/actions';
import { findCollectionByUid, findItemInCollection } from 'utils/collections';
import { originsOf, outcomeOf } from 'utils/journey';

// The variables of an answer reach the store a moment after the answer itself.
const VALUES_TIMEOUT_MS = 5000;

const waitUntil = (store, isReady) => new Promise((resolve) => {
  if (isReady()) return resolve(true);
  let timer;
  const stop = store.subscribe(() => {
    if (!isReady()) return;
    clearTimeout(timer);
    stop();
    resolve(true);
  });
  timer = setTimeout(() => {
    stop();
    resolve(false);
  }, VALUES_TIMEOUT_MS);
});

/**
 * Sends several requests of a collection one after the other, each once the values it takes from the ones before are
 * there. Stops at the first that fails, or that does not give what the next needs, and says which.
 */
const useSendSteps = (collectionUid) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const store = useStore();
  const [sendingUid, setSendingUid] = useState(null);

  const collectionNow = () => findCollectionByUid(store.getState().collections.collections, collectionUid);
  const missingFor = (uid, sent) =>
    originsOf(collectionNow(), uid).filter(({ from, giver, hasValue }) => from === 'answer' && !hasValue && sent.has(giver));

  // A value of an earlier send may be there already, so having one does not tell that it is the one just given.
  const hasDelivered = (uid) => {
    const item = findItemInCollection(collectionNow(), uid);
    return !item || !['http-request', 'graphql-request'].includes(item.type) || item.valuesDeliveredFor === item.requestUid;
  };

  const run = async (uids) => {
    const sent = new Set();
    for (const uid of uids) {
      const item = findItemInCollection(collectionNow(), uid);
      if (!item) return;

      if (!await waitUntil(store, () => !missingFor(uid, sent).length)) {
        const [missing] = missingFor(uid, sent);
        const giver = findItemInCollection(collectionNow(), missing?.giver);
        if (giver) {
          toast.error(t('JOURNEY.GAVE_NOTHING', { request: giver.name, name: missing.name, interpolation: { escapeValue: false } }));
          return;
        }
      }

      setSendingUid(uid);
      await dispatch(sendRequest(item, collectionUid));
      sent.add(uid);

      const isLast = uid === uids[uids.length - 1];
      const outcome = outcomeOf(findItemInCollection(collectionNow(), uid));
      // Without an answer the person closed the dialog that asked for a value.
      if (outcome.state === 'idle') return;
      if (outcome.state === 'failed' && !isLast) {
        toast.error(t('JOURNEY.STOPPED_AT', { request: item.name, status: outcome.status || t('JOURNEY.NO_ANSWER'), interpolation: { escapeValue: false } }));
        return;
      }
      if (!isLast) await waitUntil(store, () => hasDelivered(uid));
    }
  };

  const send = async (uids) => {
    setSendingUid(uids[0]);
    try {
      await run(uids);
    } catch (error) {
      toast.error(error?.message || String(error));
    } finally {
      setSendingUid(null);
    }
  };

  return { send, sendingUid };
};

export default useSendSteps;
