let mockStoreData = {};

jest.mock('electron-store', () => {
  return { default: jest.fn().mockImplementation((opts = {}) => {
    mockStoreData = { ...(opts.defaults || {}) };
    return {
      get store() {
        return mockStoreData;
      },
      set store(value) {
        mockStoreData = value;
      },
      get: (key, fallback) => (key in mockStoreData ? mockStoreData[key] : fallback),
      set: (key, value) => {
        mockStoreData[key] = value;
      },
      delete: (key) => {
        delete mockStoreData[key];
      }
    };
  }) };
});

const snapshotManager = require('../../src/services/snapshot');

const workspacePath = '/workspaces/my-workspace';

const save = (workspace) =>
  snapshotManager.saveSnapshot({
    version: '0.0.1',
    activeWorkspacePath: workspacePath,
    extras: { devTools: { open: false, activeTab: '', tabs: {} } },
    workspaces: [
      {
        pathname: workspacePath,
        environment: '',
        lastActiveCollectionPathname: null,
        activeWorkspaceTabType: null,
        sorting: 'default',
        collections: [],
        ...workspace
      }
    ],
    collections: []
  });

const savedWorkspace = () => snapshotManager.getSnapshot().workspaces[0];
const collectionPathname = `${workspacePath}/api`;
const split = {
  orientation: 'vertical',
  otherFirst: true,
  collectionPathname,
  tab: { accessor: 'pathname', value: `${collectionPathname}/users.yml` }
};

describe('workspace snapshot: split work area', () => {
  beforeEach(() => {
    mockStoreData = { workspaces: [], collections: [] };
    snapshotManager._lookupCache = null;
  });

  it('remembers the split and the request its other pane shows', () => {
    expect(save({ split })).toBe(true);

    expect(savedWorkspace().split).toEqual(split);
  });

  it('records no split when a workspace has none, as older snapshots do', () => {
    save({});

    expect(savedWorkspace().split).toBeNull();
  });

  it('drops a split it cannot place', () => {
    save({ split: { ...split, orientation: 'diagonal' } });
    expect(savedWorkspace().split).toBeNull();

    save({ split: { ...split, tab: { accessor: 'nowhere', value: 'x' } } });
    expect(savedWorkspace().split).toBeNull();
  });

  it('forgets the split when the snapshot is reset', () => {
    save({ split });

    snapshotManager.resetSnapshot();

    expect(savedWorkspace().split).toBeNull();
  });
});
