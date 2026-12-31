import { configureStore } from '@reduxjs/toolkit';
import toast from 'react-hot-toast';
import collectionsReducer from './index';
import { handleMultipleCollectionItemsDrop, renameItem } from './actions';

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { error: jest.fn(), success: jest.fn() }
}));

const reason = '"users", or a file inside it, is open in another program.';
const failsWith = (channel, name) => {
  window.ipcRenderer = {
    invoke: jest.fn((called) => called === channel
      ? Promise.reject(new Error(`Error invoking remote method '${channel}': ${name}: ${reason}`))
      : Promise.resolve())
  };
};

const folder = (uid) => ({ uid, name: uid, filename: uid, type: 'folder', pathname: `/api/${uid}`, items: [], seq: 1 });
const users = folder('users');
const orders = folder('orders');
const createStore = () => configureStore({
  reducer: { collections: collectionsReducer },
  preloadedState: {
    collections: {
      collections: [{ uid: 'c1', name: 'api', pathname: '/api', format: 'bru', items: [users, orders] }],
      collectionSortOrder: 'default',
      activeConnections: []
    }
  },
  middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false })
});

describe('a folder that is open in another program', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    console.error.mockRestore();
    delete window.ipcRenderer;
  });

  const rename = () => createStore().dispatch(renameItem({ newName: 'people', newFilename: 'people', itemUid: 'users', collectionUid: 'c1' }));

  it.each(['PathInUseError', 'PathNotRestoredError'])('says why it was not renamed (%s)', async (name) => {
    failsWith('renderer:rename-item-filename', name);
    await expect(rename()).rejects.toThrow(new Error(reason));
  });

  it('keeps the general message for any other failure', async () => {
    failsWith('renderer:rename-item-filename', 'Error');
    await expect(rename()).rejects.toThrow('Failed to rename the item');
  });

  it('says why it was not moved, without the technical prefix', async () => {
    failsWith('renderer:move-item', 'PathInUseError');
    await expect(createStore().dispatch(handleMultipleCollectionItemsDrop({
      targetItem: orders,
      draggedItems: [{ ...users, sourceCollectionUid: 'c1' }],
      dropType: 'inside',
      collectionUid: 'c1'
    }))).rejects.toThrow();
    expect(toast.error).toHaveBeenCalledWith(reason);
  });
});
