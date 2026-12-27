import '@testing-library/jest-dom';
import React from 'react';
import toast from 'react-hot-toast';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import ProjectRoutes from './index';

jest.mock('react-hot-toast', () => Object.assign(jest.fn(), { success: jest.fn() }));
jest.mock('components/ToolHint', () => ({ text, children, tooltipTestId }) => (
  <span>
    {children}
    <span data-testid={tooltipTestId}>{text}</span>
  </span>
));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({
  browseDirectory: jest.fn(() => () => Promise.resolve('/code/shop-api')),
  importEnvironment: jest.fn(() => () => Promise.resolve())
}));
let mockNextId = 0;
jest.mock('nanoid', () => ({ nanoid: () => `n${mockNextId++}`, customAlphabet: () => () => `u${mockNextId++}` }));
jest.mock('hooks/useProjectRoutes', () => ({
  __esModule: true,
  default: jest.fn(),
  inspectProject: jest.fn((projectPath) => Promise.resolve({ projectPath, servers: [], parts: [] })),
  linkProject: jest.fn(() => Promise.resolve({ projectPath: '/code/shop-api', routeCount: 2 })),
  describeProjectRead: jest.fn(() => 'Found 2 routes in shop-api'),
  readServerDescription: jest.fn(() => Promise.resolve({ url: 'http://localhost:3000/openapi.json' })),
  forgetServerDescription: jest.fn()
}));

const { importEnvironment } = jest.requireMock('providers/ReduxStore/slices/collections/actions');
const { default: useProjectRoutes, linkProject, readServerDescription, forgetServerDescription } = jest.requireMock('hooks/useProjectRoutes');

const renderBlock = (collection) => render(
  <Provider store={configureStore({ reducer: () => ({ globalEnvironments: { globalEnvironments: [], activeGlobalEnvironmentUid: null } }) })}>
    <ThemeProvider theme={themes.light}>
      <ProjectRoutes collection={{ uid: 'c1', pathname: '/collections/shop', ...collection }} />
    </ThemeProvider>
  </Provider>
);

describe('ProjectRoutes', () => {
  beforeEach(() => jest.clearAllMocks());

  it('offers linking as a block of its own, describing on hover what it gives', async () => {
    useProjectRoutes.mockReturnValue({ projectPath: null });
    renderBlock();
    const link = screen.getByTestId('project-routes-link');
    expect(link).toHaveClass('project-link');
    expect(link).toHaveTextContent('Choose folder…');
    expect(screen.getByTestId('project-routes-link-tooltip')).toHaveTextContent('suggests them while you type a URL');

    fireEvent.click(link);
    await waitFor(() => expect(linkProject).toHaveBeenCalledWith('/collections/shop', '/code/shop-api'));
  });

  describe('without an environment for the project', () => {
    const localSetup = { servers: [{ url: 'http://localhost:4100', location: 'src/app.js:3' }, { url: 'http://localhost:8080', framework: 'Spring Boot' }], variables: [] };
    const items = [{ uid: 'r', name: 'r', type: 'http-request', request: { method: 'GET', url: '{{baseUrl}}/x', headers: [{ name: 'k', value: '{{apiKey}}', enabled: true }], params: [] } }];
    beforeEach(() => useProjectRoutes.mockReturnValue({ projectPath: '/code/shop-api', source: 'none', routeCount: 0, frameworks: [], localSetup }));

    it('creates the one the user reviews', async () => {
      renderBlock({ items, environments: [] });
      expect(screen.getByTestId('prepare-environment')).toHaveTextContent('No environment defines baseUrl and apiKey');
      fireEvent.click(screen.getByTestId('prepare-environment'));

      expect(screen.getByTestId('prepare-environment-server')).toHaveValue('http://localhost:4100');
      fireEvent.click(screen.getByRole('button', { name: 'http://localhost:8080' }));
      fireEvent.change(screen.getByLabelText('apiKey'), { target: { value: 'abc' } });
      fireEvent.click(screen.getByTestId('prepare-environment-modal-submit-btn'));

      await waitFor(() => expect(importEnvironment).toHaveBeenCalledWith({
        name: 'Local',
        collectionUid: 'c1',
        variables: [
          expect.objectContaining({ name: 'baseUrl', value: 'http://localhost:8080', secret: false }),
          expect.objectContaining({ name: 'apiKey', value: 'abc', secret: true })
        ]
      }));
      await waitFor(() => expect(screen.queryByTestId('prepare-environment-modal')).not.toBeInTheDocument());
    });

    it('offers nothing once an environment has the address', () => {
      renderBlock({ items, environments: [{ uid: 'e', name: 'Dev', variables: [{ name: 'baseUrl', value: 'x' }] }] });
      expect(screen.queryByTestId('prepare-environment')).not.toBeInTheDocument();
    });
  });

  it('shows the linked folder as a plain row once linked', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop-api', source: 'code', routeCount: 2, frameworks: [{ id: 'express', name: 'Express' }] });
    renderBlock();
    expect(screen.queryByTestId('project-routes-link')).not.toBeInTheDocument();
    expect(screen.getByTestId('project-routes-summary')).toHaveTextContent('shop-api');
  });

  const linked = { projectPath: '/code/shop-api', source: 'code', routeCount: 2, frameworks: [{ id: 'express', name: 'Express' }] };
  const get = (url) => ({ uid: url, type: 'http-request', request: { method: 'GET', url } });

  it('proposes the local server the requests call, and asks only the one the user confirms', async () => {
    useProjectRoutes.mockReturnValue(linked);
    renderBlock({ items: [get('https://api.shop.test/users'), get('http://localhost:3000/api/users?page=1')] });
    fireEvent.click(screen.getByTestId('project-routes-toggle'));
    fireEvent.click(screen.getByTestId('project-routes-server-open'));
    const address = screen.getByTestId('project-routes-server-address');
    expect(address).toHaveValue('http://localhost:3000');
    expect(readServerDescription).not.toHaveBeenCalled();

    fireEvent.change(address, { target: { value: '' } });
    expect(screen.getByTestId('project-routes-server-read')).toBeDisabled();
    fireEvent.change(address, { target: { value: 'localhost:4000/docs' } });
    fireEvent.click(screen.getByTestId('project-routes-server-read'));
    await waitFor(() => expect(readServerDescription).toHaveBeenCalledWith(expect.objectContaining({ uid: 'c1' }), 'http://localhost:4000'));
    await waitFor(() => expect(screen.queryByTestId('project-routes-server-form')).not.toBeInTheDocument());
  });

  it('keeps the address when the server gave nothing, to correct it', async () => {
    readServerDescription.mockResolvedValueOnce({ error: 'unreachable' });
    useProjectRoutes.mockReturnValue(linked);
    renderBlock({ items: [get('http://localhost:3000/users')] });
    fireEvent.click(screen.getByTestId('project-routes-toggle'));
    fireEvent.click(screen.getByTestId('project-routes-server-open'));
    fireEvent.click(screen.getByTestId('project-routes-server-read'));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('localhost:3000 did not answer'));
    expect(screen.getByTestId('project-routes-server-address')).toHaveValue('http://localhost:3000');
  });

  it('says where the description came from, and reads it again or stops using it', async () => {
    useProjectRoutes.mockReturnValue({ ...linked, source: 'server', specUrl: 'http://localhost:3000/openapi.json', readAt: 5 });
    renderBlock();
    fireEvent.click(screen.getByTestId('project-routes-toggle'));
    expect(screen.getByTestId('project-routes-server-source')).toHaveTextContent('http://localhost:3000/openapi.json');
    fireEvent.click(screen.getByTestId('project-routes-server-again'));
    await waitFor(() => expect(readServerDescription).toHaveBeenCalledWith(expect.anything(), 'http://localhost:3000'));
    fireEvent.click(screen.getByTestId('project-routes-server-forget'));
    expect(forgetServerDescription).toHaveBeenCalledTimes(1);
  });

  it('has nothing to ask a server when the folder has a description of its own', () => {
    useProjectRoutes.mockReturnValue({ ...linked, source: 'file', specFile: 'openapi.yaml' });
    renderBlock();
    fireEvent.click(screen.getByTestId('project-routes-toggle'));
    expect(screen.queryByTestId('project-routes-server-open')).not.toBeInTheDocument();
  });
});
