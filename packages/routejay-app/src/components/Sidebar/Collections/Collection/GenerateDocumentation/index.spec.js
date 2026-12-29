import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore, createSlice } from '@reduxjs/toolkit';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import * as FileSaver from 'file-saver';
import toast from 'react-hot-toast';
import { generateApiDocs } from '@routejay/common';
import GenerateDocumentation from './index';

let mockGitRemote = { gitCollectionUrl: null, isResolved: true };

jest.mock('hooks/useCollectionGitRemoteUrl', () => ({
  __esModule: true,
  default: () => mockGitRemote
}));

jest.mock('@routejay/common/api-docs-viewer', () => ({ js: 'js', css: 'css' }));
jest.mock('components/Portal', () => ({
  __esModule: true,
  default: ({ children }) => <div>{children}</div>
}));

jest.mock('components/Modal', () => ({
  __esModule: true,
  default: (props) => (
    <div data-testid="mock-modal">
      <div data-testid="modal-title">{props.title}</div>
      {props.children}
      <button data-testid="generate-btn" disabled={props.confirmDisabled} onClick={props.handleConfirm}>
        {props.confirmText}
      </button>
      <button data-testid="cancel-btn" onClick={props.handleCancel}>
        {props.cancelText}
      </button>
    </div>
  )
}));

jest.mock('file-saver', () => ({ saveAs: jest.fn() }));

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() }
}));

jest.mock('utils/collections/index', () => ({
  ...jest.requireActual('utils/collections/index'),
  transformCollectionToSaveToExportAsFile: (collection) => collection
}));

jest.mock('@routejay/common', () => ({
  ...jest.requireActual('@routejay/common'),
  generateApiDocs: jest.fn(() => ({ content: '<html>docs</html>', hiddenSecrets: 0 }))
}));

const buildCollection = (overrides = {}) => ({
  uid: 'col-1',
  name: 'My Collection',
  pathname: '/tmp/my-collection',
  routejayConfig: { opencollection: '1.0.0', name: 'My Collection', version: '2.0' },
  root: {},
  items: [],
  environments: [],
  ...overrides
});

const buildTaggedCollection = () => buildCollection({
  items: [
    {
      uid: 'folder-users',
      name: 'Users',
      type: 'folder',
      items: [
        { uid: 'req-list-users', name: 'List users', type: 'http-request', tags: ['smoke'], request: {} },
        { uid: 'req-delete-user', name: 'Delete user', type: 'http-request', tags: ['wip'], request: {} }
      ]
    },
    {
      uid: 'folder-admin',
      name: 'Admin',
      type: 'folder',
      items: [{ uid: 'req-audit-log', name: 'Audit log', type: 'http-request', tags: ['wip'], request: {} }]
    },
    { uid: 'req-health', name: 'Health', type: 'http-request', tags: ['smoke'], request: {} },
    { uid: 'req-ping', name: 'Ping', type: 'http-request', tags: [], request: {} }
  ]
});

const switchToTagFilter = () => {
  fireEvent.click(screen.getByTestId('docs-advanced-toggle'));
  fireEvent.click(screen.getByTestId('docs-requests-filter'));
};

const addTag = (listLabel, tag) => {
  const input = screen.getByLabelText(listLabel);
  fireEvent.change(input, { target: { value: tag } });
  fireEvent.keyDown(input, { key: 'Enter' });
};

const expectSummary = (folders, requests) => {
  const summary = within(screen.getByTestId('version-summary'));
  expect(summary.getByText(folders)).toBeInTheDocument();
  expect(summary.getByText(requests)).toBeInTheDocument();
};

const renderModal = (collection, onClose = jest.fn(), { folderUid, globalEnvironments = { globalEnvironments: [], activeGlobalEnvironmentUid: null } } = {}) => {
  const collections = collection ? [collection] : [];
  const slice = createSlice({ name: 'collections', initialState: { collections }, reducers: {} });
  const store = configureStore({ reducer: { collections: slice.reducer, globalEnvironments: () => globalEnvironments } });
  const utils = render(
    <Provider store={store}>
      <ThemeProvider theme={themes.light}>
        <GenerateDocumentation collectionUid="col-1" folderUid={folderUid} onClose={onClose} />
      </ThemeProvider>
    </Provider>
  );
  return { ...utils, onClose };
};

beforeEach(() => {
  mockGitRemote = { gitCollectionUrl: null, isResolved: true };
  generateApiDocs.mockClear();
  FileSaver.saveAs.mockClear();
});

describe('GenerateDocumentation', () => {
  it('shows a "Collection not found" message when the collection is missing', () => {
    renderModal(null);
    expect(screen.getByText(/Collection not found/i)).toBeInTheDocument();
    expect(screen.queryByTestId('docs-advanced-toggle')).not.toBeInTheDocument();
  });

  it('keeps Generate disabled until the git remote url has resolved', () => {
    mockGitRemote = { gitCollectionUrl: null, isResolved: false };
    renderModal(buildCollection());
    expect(screen.getByTestId('generate-btn')).toBeDisabled();
  });

  it('enables Generate once the git remote url has resolved', () => {
    mockGitRemote = { gitCollectionUrl: 'https://github.com/org/repo.git', isResolved: true };
    renderModal(buildCollection());
    expect(screen.getByTestId('generate-btn')).toBeEnabled();
  });

  it('generates docs with the resolved git url, the shared filename, and the format-aware version', async () => {
    mockGitRemote = { gitCollectionUrl: 'https://github.com/org/repo.git', isResolved: true };
    const { onClose } = renderModal(buildCollection({ name: 'My Collection' }));

    fireEvent.click(screen.getByTestId('generate-btn'));
    await waitFor(() => expect(generateApiDocs).toHaveBeenCalled());

    expect(generateApiDocs).toHaveBeenCalledTimes(1);
    const [, options] = generateApiDocs.mock.calls[0];
    expect(options.gitCollectionUrl).toBe('https://github.com/org/repo.git');
    expect(options.collectionVersion).toBe('2.0');
    expect(options.viewer).toMatchObject({ js: 'js', css: 'css' });
    expect(options).toMatchObject({ tryIt: true, includeScripts: false, globalVariables: undefined, folderPath: [] });
    expect(options.tags).toEqual({ include: [], exclude: [] });
    expect(FileSaver.saveAs).toHaveBeenCalledWith(expect.any(Blob), 'My Collection-documentation.html');
    expect(onClose).toHaveBeenCalled();
  });

  it('omits the git url when the include-git-link toggle is turned off', async () => {
    mockGitRemote = { gitCollectionUrl: 'https://github.com/org/repo.git', isResolved: true };
    renderModal(buildCollection());

    fireEvent.click(screen.getByTestId('docs-advanced-toggle'));
    fireEvent.click(screen.getByTestId('docs-git-link-toggle').querySelector('input[type="checkbox"]'));

    fireEvent.click(screen.getByTestId('generate-btn'));
    await waitFor(() => expect(generateApiDocs).toHaveBeenCalled());

    const [, options] = generateApiDocs.mock.calls[0];
    expect(options.gitCollectionUrl).toBeUndefined();
  });

  it('hides the git repo URL toggle when the collection has no git url', () => {
    mockGitRemote = { gitCollectionUrl: null, isResolved: true };
    renderModal(buildCollection());

    fireEvent.click(screen.getByTestId('docs-advanced-toggle'));

    expect(screen.queryByTestId('docs-git-link')).not.toBeInTheDocument();
  });

  it('shows the git repo URL toggle switched on by default when a git url is present', () => {
    mockGitRemote = { gitCollectionUrl: 'https://github.com/org/repo.git', isResolved: true };
    renderModal(buildCollection());

    fireEvent.click(screen.getByTestId('docs-advanced-toggle'));

    expect(screen.getByTestId('docs-git-link')).toBeInTheDocument();
    expect(screen.getByTestId('docs-git-link-toggle').querySelector('input[type="checkbox"]')).toBeChecked();
  });

  it('documents only the folder it was opened from, and says so', async () => {
    renderModal(buildTaggedCollection(), jest.fn(), { folderUid: 'folder-users' });
    expect(screen.getByTestId('collection-name')).toHaveTextContent('My Collection / Users');
    expectSummary('1 Folder', '2 requests');
    fireEvent.click(screen.getByTestId('generate-btn'));
    await waitFor(() => expect(FileSaver.saveAs).toHaveBeenCalledWith(expect.any(Blob), 'My Collection - Users-documentation.html'));
    expect(generateApiDocs.mock.calls[0][1].folderPath).toEqual(['Users']);
  });

  it('adds the variables of the global environment, inherited ones too, only when asked for', async () => {
    const variable = (name, value) => ({ name, value, enabled: true, secret: false });
    renderModal(buildCollection(), jest.fn(), {
      globalEnvironments: {
        activeGlobalEnvironmentUid: 'g2',
        globalEnvironments: [
          { uid: 'g1', name: 'Base', variables: [variable('host', 'https://x.test')] },
          { uid: 'g2', name: 'Dev', extends: 'Base', variables: [variable('page', '1')] }
        ]
      }
    });
    fireEvent.click(screen.getByTestId('docs-advanced-toggle'));
    fireEvent.click(screen.getByTestId('docs-globals-toggle').querySelector('input[type="checkbox"]'));
    fireEvent.click(screen.getByTestId('generate-btn'));
    await waitFor(() => expect(generateApiDocs).toHaveBeenCalled());
    expect(generateApiDocs.mock.calls[0][1].globalVariables.map(({ name }) => name).sort()).toEqual(['host', 'page']);
  });

  it('says how many secrets were left out', async () => {
    generateApiDocs.mockReturnValueOnce({ content: '', hiddenSecrets: 2 });
    renderModal(buildCollection());
    fireEvent.click(screen.getByTestId('generate-btn'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('2 values that looked like secrets')));
  });

  describe('folder and request counts', () => {
    it('shows every folder and request when no tag filter is applied', () => {
      renderModal(buildTaggedCollection());
      expectSummary('2 Folders', '5 requests');
    });

    it('counts only the requests that carry an included tag, and only the folders that still hold one', () => {
      renderModal(buildTaggedCollection());
      switchToTagFilter();
      addTag('Include Tags', 'smoke');
      expectSummary('1 Folder', '2 requests');
    });

    it('leaves out the requests that carry an excluded tag and any folder that ends up empty', () => {
      renderModal(buildTaggedCollection());
      switchToTagFilter();
      addTag('Exclude Tags', 'wip');
      expectSummary('1 Folder', '3 requests');
    });

    it('goes back to the full counts when the user switches to All requests', () => {
      renderModal(buildTaggedCollection());
      switchToTagFilter();
      addTag('Include Tags', 'smoke');
      expectSummary('1 Folder', '2 requests');

      fireEvent.click(screen.getByTestId('docs-requests-all'));
      expectSummary('2 Folders', '5 requests');
    });

    it('generates the docs with the same tags the counts were based on', async () => {
      renderModal(buildTaggedCollection());
      switchToTagFilter();
      addTag('Include Tags', 'smoke');
      addTag('Exclude Tags', 'wip');
      expectSummary('1 Folder', '2 requests');

      fireEvent.click(screen.getByTestId('generate-btn'));
      await waitFor(() => expect(generateApiDocs).toHaveBeenCalled());

      const [, options] = generateApiDocs.mock.calls[0];
      expect(options.tags).toEqual({ include: ['smoke'], exclude: ['wip'] });
    });
  });

  describe('counts leave out unsaved requests, which never reach the generated file', () => {
    it('shows no requests for a collection whose only request has not been saved yet', () => {
      renderModal(buildCollection({
        items: [{ uid: 'req-draft', name: 'Untitled', type: 'http-request', isTransient: true, request: {} }]
      }));

      expectSummary('0 Folders', '0 requests');
    });

    it('counts the saved requests and leaves out the unsaved one sitting beside them', () => {
      renderModal(buildCollection({
        items: [
          { uid: 'req-saved', name: 'Health', type: 'http-request', request: {} },
          { uid: 'req-draft', name: 'Untitled', type: 'http-request', isTransient: true, request: {} }
        ]
      }));

      expectSummary('0 Folders', '1 request');
    });

    it('leaves out an unsaved request nested inside a folder', () => {
      renderModal(buildCollection({
        items: [{
          uid: 'folder-users',
          name: 'Users',
          type: 'folder',
          items: [
            { uid: 'req-saved', name: 'List users', type: 'http-request', request: {} },
            { uid: 'req-draft', name: 'Untitled', type: 'http-request', isTransient: true, request: {} }
          ]
        }]
      }));

      expectSummary('1 Folder', '1 request');
    });

    it('still counts a folder whose only request is unsaved, since the folder itself is in the generated file', () => {
      renderModal(buildCollection({
        items: [{
          uid: 'folder-users',
          name: 'Users',
          type: 'folder',
          items: [{ uid: 'req-draft', name: 'Untitled', type: 'http-request', isTransient: true, request: {} }]
        }]
      }));

      expectSummary('1 Folder', '0 requests');
    });

    it('counts a saved request that has unsaved edits, because the docs still include it', () => {
      renderModal(buildCollection({
        items: [{
          uid: 'req-edited',
          name: 'Health',
          type: 'http-request',
          request: {},
          draft: { type: 'http-request', request: {} }
        }]
      }));

      expectSummary('0 Folders', '1 request');
    });

    it('counts the request once it has been saved', () => {
      renderModal(buildCollection({
        items: [{ uid: 'req-saved', name: 'Untitled', type: 'http-request', isTransient: false, request: {} }]
      }));

      expectSummary('0 Folders', '1 request');
    });
  });
});
