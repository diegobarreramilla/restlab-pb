let mockStoreData = {};

jest.mock('electron-store', () => ({ default: jest.fn().mockImplementation(() => ({
  get store() {
    return mockStoreData;
  },
  set store(value) {
    mockStoreData = value;
  }
})) }));

const snapshotManager = require('../../src/services/snapshot');

const pathname = '/workspaces/mine/api';

const save = (runnerChoice) => {
  snapshotManager._lookupCache = null;
  return snapshotManager.saveSnapshot({
    version: '0.0.1',
    activeWorkspacePath: null,
    extras: { devTools: { open: false, activeTab: '', tabs: {} } },
    workspaces: [],
    collections: [{
      pathname,
      workspacePathname: '',
      environment: { collection: '', global: '' },
      isOpen: true,
      isMounted: true,
      activeTab: null,
      tabs: [],
      runnerChoice
    }]
  });
};

describe('collection snapshot: what the runner keeps', () => {
  it('gives back the order and what was left out', () => {
    const runnerChoice = { order: ['b', 'a'], leftOut: ['a'] };
    expect(save(runnerChoice)).toBe(true);
    expect(snapshotManager.getCollection(pathname).runnerChoice).toEqual(runnerChoice);
  });

  it('survives a change of environment', async () => {
    const runnerChoice = { order: ['b', 'a'], leftOut: [] };
    save(runnerChoice);
    await snapshotManager.updateCollectionEnvironment({ collectionPath: pathname, selectedEnvironment: '' });
    expect(snapshotManager.getCollection(pathname).runnerChoice).toEqual(runnerChoice);
  });

  it('has none in older snapshots, nor when it cannot be read', () => {
    save(undefined);
    expect(snapshotManager.getCollection(pathname).runnerChoice).toBeNull();
    save({ order: 'b' });
    expect(snapshotManager.getCollection(pathname).runnerChoice).toBeNull();
  });
});
