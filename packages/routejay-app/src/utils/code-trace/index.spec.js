import { configureStore } from '@reduxjs/toolkit';
import codeTraceReducer, { codeTraceTurnedOn } from 'providers/ReduxStore/slices/code-trace';
import { connectCodeTrace, withCodeTrace } from './index';

const collection = { uid: 'c1', pathname: '/shop' };
const answer = { status: 200, requestSent: { url: 'http://localhost:3000/a', method: 'GET' } };

describe('the code a send ran', () => {
  let store;
  let invoke;
  const send = (request = async () => answer) => withCodeTrace({ collection, itemUid: 'i1', requestUid: 'r1', dispatch: store.dispatch, getState: store.getState }, request);
  const sends = () => store.getState().codeTrace.sends;

  beforeEach(() => {
    store = configureStore({ reducer: { codeTrace: codeTraceReducer } });
    invoke = jest.fn(async (channel) => (channel.endsWith('start') ? { traceId: 't1' } : { functions: [], end: null }));
    window.ipcRenderer = { invoke };
  });

  it('is not asked for while it is off', async () => {
    expect(await send()).toBe(answer);
    expect(invoke).not.toHaveBeenCalled();
    expect(sends()).toEqual({});
  });

  it('is kept beside the request, and the answer is the same', async () => {
    store.dispatch(codeTraceTurnedOn({ collectionUid: 'c1', port: 9229 }));
    expect(await send()).toBe(answer);
    await Promise.resolve();
    expect(invoke).toHaveBeenLastCalledWith('renderer:code-trace:collect', { traceId: 't1', status: 200, ...answer.requestSent });
    await new Promise((resolve) => setTimeout(resolve));
    expect(sends().i1).toEqual({ requestUid: 'r1', isDone: true, functions: [], end: null });
  });

  it('does not hold up a send when the server cannot be watched or the send fails', async () => {
    store.dispatch(codeTraceTurnedOn({ collectionUid: 'c1', port: 9229 }));
    await expect(send(async () => {
      throw new Error('cancelled');
    })).rejects.toThrow('cancelled');
    expect(invoke).toHaveBeenLastCalledWith('renderer:code-trace:cancel', { traceId: 't1' });
    invoke.mockResolvedValue({ error: 'not-listening' });
    expect(await send()).toBe(answer);
    expect(sends().i1).toEqual({ requestUid: 'r1', isDone: true, error: 'not-listening' });
  });

  it('turns on only for a server that answers', async () => {
    invoke.mockResolvedValueOnce({ error: 'other-project' });
    expect(await store.dispatch(connectCodeTrace(collection, 9229))).toBe('other-project');
    expect(store.getState().codeTrace.ports).toEqual({});
    expect(await store.dispatch(connectCodeTrace(collection, 9230))).toBe(null);
    expect(store.getState().codeTrace.ports).toEqual({ c1: 9230 });
  });
});
