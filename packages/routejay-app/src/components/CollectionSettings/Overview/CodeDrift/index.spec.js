import '@testing-library/jest-dom';
import React from 'react';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import CodeDrift from './index';

jest.mock('nanoid', () => {
  let counter = 0;
  const next = () => String(counter++).padStart(21, '0');
  return { nanoid: next, customAlphabet: () => next };
});
jest.mock('hooks/useProjectRoutes', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('hooks/useRouteCommits', () => ({ __esModule: true, default: jest.fn(() => ({})) }));
jest.mock('providers/ReduxStore/slices/tabs', () => ({ addTab: jest.fn((payload) => ({ type: 'tabs/addTab', payload })) }));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({
  applyDriftFix: jest.fn(() => () => true),
  verifyDriftFix: jest.fn(() => ({ type: 'verify' })),
  createRequestsFromCode: jest.fn(() => async () => ({ created: 1, failed: [] }))
}));

const { default: useProjectRoutes } = jest.requireMock('hooks/useProjectRoutes');
const { addTab } = jest.requireMock('providers/ReduxStore/slices/tabs');
const { default: useRouteCommits } = jest.requireMock('hooks/useRouteCommits');
const { applyDriftFix, verifyDriftFix, createRequestsFromCode } = jest.requireMock('providers/ReduxStore/slices/collections/actions');

const spec = {
  openapi: '3.0.0',
  paths: {
    '/users': { get: { 'x-routejay-source': 'src/users.js:10' }, post: { 'x-routejay-source': 'src/users.js:30' } },
    '/users/{userId}': { patch: { 'x-routejay-source': 'src/users.js:20' } }
  }
};

const request = (name, method, url) => ({ uid: `uid-${name}`, name, type: 'http-request', request: { method, url } });

const collection = (items, extra) => ({ ...extra, uid: 'c1', name: 'Shop', pathname: '/collections/shop', items });

const renderBlock = (items, state = {}, extra = {}) => {
  const store = configureStore({ reducer: () => state });
  const dispatch = jest.spyOn(store, 'dispatch');
  render(
    <Provider store={store}>
      <ThemeProvider theme={themes.light}>
        <CodeDrift collection={collection(items, extra)} />
      </ThemeProvider>
    </Provider>
  );
  return dispatch;
};

describe('CodeDrift', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows nothing when no project is linked', () => {
    useProjectRoutes.mockReturnValue({ projectPath: null });
    renderBlock([request('list', 'GET', '{{host}}/users')]);
    expect(screen.queryByTestId('code-drift')).not.toBeInTheDocument();
  });

  it('shows nothing when the collection agrees with the project', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec });
    renderBlock([request('list', 'GET', '{{host}}/users'), request('create', 'POST', '{{host}}/users'), request('update', 'PATCH', '{{host}}/users/:userId')]);
    expect(screen.queryByTestId('code-drift')).not.toBeInTheDocument();
  });

  it('lists each difference with the route and where the code declares it, and opens the request', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec });
    const items = [
      request('list', 'GET', '{{host}}/users'),
      { uid: 'f', name: 'Users', type: 'folder', items: [request('update', 'PUT', '{{host}}/users/:id')] },
      request('old', 'GET', '{{host}}/accounts')
    ];
    const dispatch = renderBlock(items);

    expect(screen.getByTestId('code-drift-toggle')).toHaveTextContent('3 differences with the project\'s routes');
    expect(screen.getByTestId('code-drift-toggle')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('code-drift-list')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('code-drift-toggle'));

    const rows = screen.getAllByTestId('code-drift-row');
    expect(rows.map((row) => row.dataset.kind)).toEqual(['method-changed', 'missing-route', 'new-route']);
    expect(rows[0]).toHaveTextContent('Users / update · the project now answers PATCH /users/:userIdsrc/users.js:20');
    expect(rows[1]).toHaveTextContent('old · its route is no longer in the project');
    expect(rows[2]).toHaveTextContent('POST /users · no request in the collection calls it');

    fireEvent.click(screen.getAllByTestId('code-drift-open')[0]);
    expect(addTab).toHaveBeenCalledWith(expect.objectContaining({ uid: 'uid-update', collectionUid: 'c1' }));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'tabs/addTab' }));
  });

  it('names a renamed path parameter', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec: { openapi: '3.0.0', paths: { '/users/{userId}': { get: {} } } } });
    renderBlock([request('one', 'GET', '{{host}}/users/:id')]);
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    expect(screen.getByTestId('code-drift-row')).toHaveTextContent('path parameter renamed: :id → :userId');
  });

  it('names a likely rename and several renamed parameters', () => {
    useProjectRoutes.mockReturnValue({
      projectPath: '/code/shop',
      spec: { openapi: '3.0.0', paths: { '/api/members/{id}': { get: {} }, '/orgs/{orgId}/users/{userId}': { get: {} } } }
    });
    renderBlock([request('one', 'GET', '{{host}}/api/people/:id'), request('member', 'GET', '{{host}}/orgs/:o/users/:u')]);
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    const rows = screen.getAllByTestId('code-drift-row');
    expect(rows[0]).toHaveTextContent('member · path parameters renamed: :o → :orgId, :u → :userId');
    expect(rows[1]).toHaveTextContent('one · most likely renamed to GET /api/members/:id');
  });

  it('shows the first 50 and says how many more there are', () => {
    const paths = Object.fromEntries(Array.from({ length: 53 }, (_, index) => [`/r${index}`, { get: {} }]));
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec: { openapi: '3.0.0', paths } });
    renderBlock([]);
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    expect(screen.getAllByTestId('code-drift-row')).toHaveLength(50);
    expect(screen.getByTestId('code-drift-list')).toHaveTextContent('and 3 more');
  });

  it('asks for the commits of the route files only once the list is open, and shows when each file last changed', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec });
    useRouteCommits.mockImplementation((path, files) => (files.length ? { 'src/users.js': { hash: 'a3f9c1d2e4', message: 'Rename the route', author: 'Ana', date: '2026-12-17T10:00:00Z' } } : {}));
    renderBlock([request('list', 'GET', '{{host}}/users')]);
    expect(useRouteCommits).toHaveBeenLastCalledWith('/collections/shop', [], 0);

    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    expect(useRouteCommits).toHaveBeenLastCalledWith('/collections/shop', ['src/users.js'], 1);
    const commits = screen.getAllByTestId('code-drift-commit');
    expect(commits[0]).toHaveTextContent('last commit of the file: a3f9c1d, 2026-12-17');
    expect(commits[0]).toHaveAttribute('title', 'Rename the route · Ana');

    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    useRouteCommits.mockImplementation((path, files) => (files.length ? { 'src/users.js': { hash: 'a3f9c1d2e4', message: 'm', author: 'Ana', date: '2026-12-17', uncommitted: true } } : {}));
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    expect(useRouteCommits).toHaveBeenLastCalledWith('/collections/shop', ['src/users.js'], 2);
    expect(screen.getAllByTestId('code-drift-commit')[0]).toHaveTextContent('changed since, not committed');
  });

  it('proposes a fix only where one can be worked out, shows it as a diff and applies it to the unsaved changes', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec });
    const one = { ...request('one user', 'GET', '{{host}}/users/:id'), request: { method: 'GET', url: '{{host}}/users/:id', params: [{ uid: 'p1', name: 'id', value: '7', type: 'path', enabled: true }] } };
    const dispatch = renderBlock([request('list', 'GET', '{{host}}/users'), request('gone', 'DELETE', '{{host}}/orders/:id'), one]);
    fireEvent.click(screen.getByTestId('code-drift-toggle'));

    // A method changed has a fix; a request whose route is gone has none.
    expect(screen.getAllByTestId('code-drift-fix')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('code-drift-fix'));
    const modal = screen.getByTestId('code-drift-fix-modal');
    expect(modal).toHaveTextContent('Fix for «one user»');
    expect(modal).toHaveTextContent('Current request');
    expect(modal).toHaveTextContent('With the fix');
    expect(modal).toHaveTextContent('PATCH');
    expect(screen.queryByTestId('code-drift-fix-draft')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('code-drift-fix-modal-submit-btn'));
    expect(verifyDriftFix).not.toHaveBeenCalled();
    expect(applyDriftFix).toHaveBeenCalledWith('c1', 'uid-one user', { method: 'PATCH', url: '{{host}}/users/:userId', params: [{ from: 'id', to: 'userId' }] });
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'tabs/addTab', payload: expect.objectContaining({ uid: 'uid-one user' }) }));
    expect(screen.queryByTestId('code-drift-fix-modal')).not.toBeInTheDocument();
  });

  it('proposes to add what the description asks for, and shows it before applying it', () => {
    const schema = { type: 'object', required: ['email'], properties: { email: { type: 'string', example: 'ana@example.com' } } };
    const described = { openapi: '3.0.0', info: { title: 'Shop', version: '1' }, paths: { '/users': { post: { requestBody: { content: { 'application/json': { schema } } } } } } };
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec: described });
    const create = { uid: 'uid-create', name: 'create', type: 'http-request', request: { method: 'POST', url: '{{host}}/users', params: [], headers: [], body: { mode: 'json', json: '{\n  "name": "Ana"\n}' } } };
    renderBlock([{ ...create, draft: { request: create.request } }]);
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    fireEvent.click(screen.getByTestId('code-drift-fix'));
    const modal = screen.getByTestId('code-drift-fix-modal');
    expect(modal).toHaveTextContent('Adds what the request lacks');
    expect(modal).toHaveTextContent('ana@example.com');
    expect(screen.queryByTestId('code-drift-fix-draft')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('code-drift-fix-modal-submit-btn'));
    expect(applyDriftFix).toHaveBeenCalledWith('c1', 'uid-create', expect.objectContaining({ added: expect.objectContaining({ jsonFields: [{ steps: ['email'], value: 'ana@example.com' }] }) }));
  });

  it('says that the fix replaces an unsaved URL, and that autosave will save it', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec });
    const one = request('one user', 'GET', '{{host}}/users/:id');
    renderBlock([{ ...one, draft: { request: { method: 'GET', url: '{{host}}/users/:id?x=1' } } }], { app: { preferences: { autoSave: { enabled: true } } } });
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    fireEvent.click(screen.getByTestId('code-drift-fix'));
    expect(screen.getByTestId('code-drift-fix-draft')).toHaveTextContent('replaces the unsaved method and URL');
    expect(screen.getByTestId('code-drift-fix-modal')).toHaveTextContent('applying it also saves the request');
  });

  it('sends the fixed request only when asked to, and not while it is being sent', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec });
    const one = request('one', 'GET', '{{host}}/users/:id');
    renderBlock([one]);
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    fireEvent.click(screen.getByTestId('code-drift-fix'));
    expect(screen.getByTestId('code-drift-fix-send')).toHaveTextContent('Apply and send PATCH');
    fireEvent.click(screen.getByTestId('code-drift-fix-send'));
    expect(applyDriftFix).toHaveBeenCalledTimes(1);
    expect(verifyDriftFix).toHaveBeenCalledWith('c1', 'uid-one');
    expect(screen.queryByTestId('code-drift-fix-modal')).not.toBeInTheDocument();
  });

  it('cannot send a request that is already being sent', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec });
    renderBlock([{ ...request('one', 'GET', '{{host}}/users/:id'), requestState: 'sending' }]);
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    fireEvent.click(screen.getByTestId('code-drift-fix'));
    expect(screen.getByTestId('code-drift-fix-send')).toBeDisabled();
  });

  it('does not let Enter on the send button reach the modal, and offers no fix in File Mode', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec });
    const one = request('one', 'GET', '{{host}}/users/:id');
    renderBlock([one]);
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    fireEvent.click(screen.getByTestId('code-drift-fix'));
    fireEvent.keyDown(screen.getByTestId('code-drift-fix-send'), { key: 'Enter', keyCode: 13 });
    expect(applyDriftFix).not.toHaveBeenCalled();
    expect(screen.getByTestId('code-drift-fix-modal')).toBeInTheDocument();
    cleanup();

    renderBlock([one], {}, { fileMode: true });
    fireEvent.click(screen.getByTestId('code-drift-toggle'));
    expect(screen.getAllByTestId('code-drift-row').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('code-drift-fix')).not.toBeInTheDocument();
  });

  describe('creating the requests that are missing', () => {
    beforeEach(() => useProjectRoutes.mockReturnValue({ projectPath: '/code/shop', spec }));

    it('creates the chosen ones on the server the user leaves written', async () => {
      renderBlock([]);
      fireEvent.click(screen.getByTestId('code-drift-create'));
      expect(screen.getAllByTestId('create-requests-row')).toHaveLength(3);
      expect(screen.getByTestId('create-requests-modal')).toHaveTextContent('Create 3 requests');

      fireEvent.click(screen.getAllByTestId('create-requests-choice')[1]);
      fireEvent.change(screen.getByTestId('create-requests-server'), { target: { value: 'http://localhost:4000/' } });
      fireEvent.click(screen.getByText('Create 2 requests'));

      const [collectionUid, server, requests] = createRequestsFromCode.mock.calls[0];
      expect([collectionUid, server]).toEqual(['c1', 'http://localhost:4000']);
      expect(requests.map(({ request: { method, path } }) => `${method} ${path}`)).toEqual(['GET /users', 'PATCH /users/:userId']);
      await waitFor(() => expect(screen.queryByTestId('create-requests-modal')).not.toBeInTheDocument());
    });

    it('selects a folder, or everything, at once, and creates nothing with none chosen', () => {
      renderBlock([]);
      fireEvent.click(screen.getByTestId('code-drift-create'));
      fireEvent.click(screen.getByTestId('create-requests-all'));
      expect(screen.getByText('Create requests').closest('button')).toBeDisabled();
      fireEvent.click(screen.getByTestId('create-requests-folder'));
      expect(screen.getByText('Create 3 requests').closest('button')).toBeEnabled();
    });

    it('is not offered in File Mode, while the collection loads, or when no route is new', () => {
      renderBlock([], {}, { fileMode: true });
      renderBlock([], {}, { isLoading: true });
      renderBlock([request('list', 'GET', '{{host}}/users'), request('create', 'POST', '{{host}}/users'), request('update', 'PATCH', '{{host}}/users/:id')]);
      expect(screen.getAllByTestId('code-drift')).toHaveLength(3);
      expect(screen.queryByTestId('code-drift-create')).not.toBeInTheDocument();
    });
  });
});
