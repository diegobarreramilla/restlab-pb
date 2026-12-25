import { withServerLogs } from './index';

const itemWith = (serverLogs, requestUid = 'send-1') => ({ uid: 'r1', requestUid, serverLogs });
const collectionWith = (item) => ({ uid: 'c1', items: item ? [item] : [] });
const stateWith = (item) => ({ collections: { collections: [collectionWith(item)] } });

const collecting = { status: 'collecting', lines: [] };
const done = { status: 'done', lines: [{ text: 'boom' }] };

describe('withServerLogs', () => {
  it('waits for the lines of a send that is still being collected', async () => {
    const item = itemWith(collecting);
    const getState = jest.fn()
      .mockReturnValueOnce(stateWith(item))
      .mockReturnValue(stateWith(itemWith(done)));
    const result = await withServerLogs({ item, collection: collectionWith(item), getState });
    expect(result.item.serverLogs).toEqual(done);
  });

  it.each([[null], [done]])('returns at once when there is nothing to wait for (%j)', async (serverLogs) => {
    const item = itemWith(serverLogs);
    const getState = jest.fn();
    expect((await withServerLogs({ item, collection: collectionWith(item), getState })).item).toBe(item);
    expect(getState).not.toHaveBeenCalled();
  });

  it('keeps to the send it was asked for when the request is sent again or closed', async () => {
    const item = itemWith(collecting);
    const collection = collectionWith(item);
    for (const now of [itemWith(done, 'send-2'), null]) {
      const result = await withServerLogs({ item, collection, getState: () => stateWith(now) });
      expect(result).toEqual({ item, collection });
    }
  });

  it('gives up after a while', async () => {
    const item = itemWith(collecting);
    const result = await withServerLogs({ item, collection: collectionWith(item), getState: () => stateWith(item), maxWait: 120 });
    expect(result.item.serverLogs).toEqual(collecting);
  });
});
