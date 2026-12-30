import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { useSelector } from 'react-redux';
import useProjectRoutes from 'hooks/useProjectRoutes';
import SidebarFooter from './index';

jest.mock('react-redux', () => ({ useSelector: jest.fn() }));
jest.mock('hooks/useProjectRoutes', () => jest.fn());

const collection = { uid: 'c1', pathname: '/work/shop-collection' };

const renderFooter = ({ collections = [collection], workspaces = [], collectionUpdates = {} } = {}) => {
  useSelector.mockImplementation((selector) => selector({
    tabs: { tabs: [{ uid: 't1', collectionUid: 'c1' }], activeTabUid: 't1' },
    workspaces: { workspaces },
    collections: { collections },
    openapiSync: { collectionUpdates }
  }));
  return render(
    <ThemeProvider theme={{ sidebar: { dragbar: '#333' } }}>
      <SidebarFooter />
    </ThemeProvider>
  );
};

describe('SidebarFooter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useProjectRoutes.mockReturnValue({ projectPath: null });
  });

  it('takes no room when the collection has no project and no OpenAPI description', () => {
    const { container } = renderFooter();

    expect(container).toBeEmptyDOMElement();
  });

  it('says how many routes were read and from which folder', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/work/shop-api', routeCount: 38 });
    renderFooter();

    expect(screen.getByTestId('sidebar-footer-routes')).toHaveTextContent('Project routes: 38 · read from shop-api');
  });

  it.each([
    [{ hasUpdates: false }, 'OpenAPI description up to date'],
    [{ hasUpdates: true }, 'OpenAPI description has changes to review'],
    [{ hasUpdates: false, error: 'timeout' }, 'OpenAPI description could not be checked']
  ])('tells the OpenAPI state %p', (update, text) => {
    renderFooter({ collectionUpdates: { c1: update } });

    expect(screen.getByTestId('sidebar-footer-openapi')).toHaveTextContent(text);
  });

  it('says nothing for the workspace scratch collection', () => {
    useProjectRoutes.mockReturnValue({ projectPath: '/work/shop-api', routeCount: 3 });
    const { container } = renderFooter({ workspaces: [{ uid: 'w1', scratchCollectionUid: 'c1' }] });

    expect(container).toBeEmptyDOMElement();
  });
});
