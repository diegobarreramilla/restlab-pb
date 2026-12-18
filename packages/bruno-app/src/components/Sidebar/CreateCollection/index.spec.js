import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import CreateCollection from './index';

jest.mock('react-hot-toast', () => Object.assign(jest.fn(), { error: jest.fn(), success: jest.fn() }));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({
  createCollection: jest.fn(() => () => Promise.resolve({ pathname: '/collections/shop 1', uid: 'c1' })),
  browseDirectory: jest.fn(() => () => Promise.resolve('/code/shop-api'))
}));
jest.mock('hooks/useProjectRoutes', () => ({
  linkProject: jest.fn(() => Promise.resolve({ projectPath: '/code/shop-api', routeCount: 3 })),
  describeProjectRead: jest.fn(() => 'Found 3 routes in shop-api')
}));

const { createCollection, browseDirectory } = jest.requireMock('providers/ReduxStore/slices/collections/actions');
const { linkProject } = jest.requireMock('hooks/useProjectRoutes');

const store = () => configureStore({
  reducer: (state = {
    workspaces: { workspaces: [{ uid: 'w', type: 'default' }], activeWorkspaceUid: 'w' },
    app: { preferences: { general: { defaultLocation: '/collections' } } }
  }) => state
});

const renderDialog = (onClose = jest.fn()) => {
  render(
    <Provider store={store()}>
      <ThemeProvider theme={themes.light}>
        <CreateCollection onClose={onClose} />
      </ThemeProvider>
    </Provider>
  );
  return onClose;
};

describe('CreateCollection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.ipcRenderer = { invoke: jest.fn((channel) => Promise.resolve(channel === 'renderer:find-unique-folder-name' ? 'Untitled Collection - 1' : undefined)) };
  });

  it('opens with the first free name, the location and the project folder, with what linking gives', async () => {
    renderDialog();
    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Untitled Collection - 1'));
    expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:find-unique-folder-name', 'Untitled Collection', '/collections');
    expect(screen.getByLabelText('Location')).toHaveValue('/collections');
    expect(screen.getByTestId('create-collection-project-input')).toHaveValue('');
    expect(screen.getByTestId('create-collection-project-benefits')).toHaveTextContent('suggests them as you type a URL');
  });

  it('keeps a name typed before the free name arrives', async () => {
    let answer;
    window.ipcRenderer.invoke = jest.fn(() => new Promise((resolve) => {
      answer = resolve;
    }));
    renderDialog();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'shop' } });
    answer('Untitled Collection');
    await waitFor(() => expect(window.ipcRenderer.invoke).toHaveBeenCalled());
    expect(screen.getByLabelText('Name')).toHaveValue('shop');
  });

  it('links the project folder to the folder the collection was created in', async () => {
    const onClose = renderDialog();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'shop' } });
    fireEvent.click(screen.getByTestId('create-collection-project-browse'));
    await waitFor(() => expect(screen.getByTestId('create-collection-project-input')).toHaveValue('/code/shop-api'));

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(linkProject).toHaveBeenCalledWith('/collections/shop 1', '/code/shop-api'));
    expect(createCollection).toHaveBeenCalledWith('shop', 'shop', '/collections', { format: 'yml' });
    expect(onClose).toHaveBeenCalled();
    expect(browseDirectory).toHaveBeenCalled();
  });

  it('empties the project folder when the folder picker fails', async () => {
    renderDialog();
    fireEvent.click(screen.getByTestId('create-collection-project-browse'));
    await waitFor(() => expect(screen.getByTestId('create-collection-project-input')).toHaveValue('/code/shop-api'));

    browseDirectory.mockImplementationOnce(() => () => Promise.reject(new Error('no dialog')));
    fireEvent.click(screen.getByTestId('create-collection-project-browse'));
    await waitFor(() => expect(screen.getByTestId('create-collection-project-input')).toHaveValue(''));
  });

  it('links nothing when no project folder is chosen, or it was removed', async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'shop' } });
    fireEvent.click(screen.getByTestId('create-collection-project-browse'));
    await waitFor(() => expect(screen.getByTestId('create-collection-project-clear')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('create-collection-project-clear'));

    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(createCollection).toHaveBeenCalled());
    expect(linkProject).not.toHaveBeenCalled();
  });
});
