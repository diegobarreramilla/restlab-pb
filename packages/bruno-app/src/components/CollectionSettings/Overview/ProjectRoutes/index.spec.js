import '@testing-library/jest-dom';
import React from 'react';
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
  browseDirectory: jest.fn(() => () => Promise.resolve('/code/shop-api'))
}));
jest.mock('hooks/useProjectRoutes', () => ({
  __esModule: true,
  default: jest.fn(),
  linkProject: jest.fn(() => Promise.resolve({ projectPath: '/code/shop-api', routeCount: 2 })),
  describeProjectRead: jest.fn(() => 'Found 2 routes in shop-api')
}));

const { default: useProjectRoutes, linkProject } = jest.requireMock('hooks/useProjectRoutes');

const renderBlock = () => render(
  <Provider store={configureStore({ reducer: () => ({}) })}>
    <ThemeProvider theme={themes.light}>
      <ProjectRoutes collection={{ uid: 'c1', pathname: '/collections/shop' }} />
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

  it('shows the linked folder as a plain row once linked', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/code/shop-api', source: 'code', routeCount: 2, frameworks: [{ id: 'express', name: 'Express' }] });
    renderBlock();
    expect(screen.queryByTestId('project-routes-link')).not.toBeInTheDocument();
    expect(screen.getByTestId('project-routes-summary')).toHaveTextContent('shop-api');
  });
});
