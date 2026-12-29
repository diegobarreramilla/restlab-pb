import { useCallback, useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { sendRequestSilently } from 'providers/ReduxStore/slices/collections/actions';
import { uuid } from 'utils/common';
import { cancelNetworkRequest } from 'utils/network/index';

/** Sends a request without changing anything on screen. What is still on its way when the component goes is cancelled. */
const useSilentSend = ({ item, collection }) => {
  const dispatch = useDispatch();
  const pending = useRef(new Set());

  useEffect(() => {
    const sends = pending.current;
    return () => sends.forEach((cancelTokenUid) => cancelNetworkRequest(cancelTokenUid).catch(() => {}));
  }, []);

  return useCallback(async () => {
    const cancelTokenUid = uuid();
    pending.current.add(cancelTokenUid);
    try {
      return await dispatch(sendRequestSilently({ item, collectionUid: collection.uid, cancelTokenUid }));
    } finally {
      pending.current.delete(cancelTokenUid);
    }
  }, [dispatch, item, collection.uid]);
};

export default useSilentSend;
