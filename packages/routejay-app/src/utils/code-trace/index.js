import { callIpc } from 'utils/common/ipc';
import { codeTraceSendDone, codeTraceSendStarted, codeTraceTurnedOn } from 'providers/ReduxStore/slices/code-trace';

const FAILED = { error: 'failed' };

const start = (collectionPath, port) => callIpc('renderer:code-trace:start', { collectionPath, port }).catch(() => FAILED);

/** Turns it on for a collection if its server can be watched. Resolves to the reason when it cannot, or to null. */
export const connectCodeTrace = (collection, port) => async (dispatch) => {
  const { traceId, error } = await start(collection.pathname, port);
  if (error) return error;
  await callIpc('renderer:code-trace:cancel', { traceId }).catch(() => {});
  dispatch(codeTraceTurnedOn({ collectionUid: collection.uid, port }));
  return null;
};

/**
 * Sends a request and, when the user has it on for the collection, keeps which code of their server answered it. The
 * answer never waits for that, and is the same whether it could be seen or not.
 */
export const withCodeTrace = async ({ collection, itemUid, requestUid, dispatch, getState }, send) => {
  const { ports, sends } = getState().codeTrace;
  const port = ports[collection.uid];
  if (!port) {
    if (sends[itemUid]) dispatch(codeTraceSendStarted({ itemUid }));
    return send();
  }

  const done = (result) => dispatch(codeTraceSendDone({ itemUid, requestUid, result }));
  dispatch(codeTraceSendStarted({ itemUid, requestUid }));
  const { traceId, error } = await start(collection.pathname, port);
  if (error) done({ error });
  try {
    const response = await send();
    if (traceId) {
      const { url, method } = response?.requestSent || {};
      callIpc('renderer:code-trace:collect', { traceId, url, method, status: response?.status }).catch(() => FAILED).then(done);
    }
    return response;
  } catch (failure) {
    if (traceId) {
      callIpc('renderer:code-trace:cancel', { traceId }).catch(() => {});
      done({ error: 'not-received' });
    }
    throw failure;
  }
};
