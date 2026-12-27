import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Provider } from 'react-redux';
import { ThemeProvider } from 'styled-components';
import { configureStore } from '@reduxjs/toolkit';
import { HotkeysContext } from 'providers/Hotkeys';
import ModuleList from './index';

jest.mock('components/ModuleScreens', () => ({ preloadModuleScreens: jest.fn() }));

beforeAll(() => {
  global.requestIdleCallback = (callback) => setTimeout(callback, 0);
  global.cancelIdleCallback = (handle) => clearTimeout(handle);
});

const theme = { sidebar: { collection: { item: { hoverBg: '#eee' } } } };

const renderNav = (activeTab, props = {}) => {
  const store = configureStore({
    reducer: {
      tabs: (state = { tabs: [activeTab], activeTabUid: activeTab.uid }) => state,
      collections: (state = { collections: [{ uid: 'c1', items: [], settingsSelectedTab: 'overview' }] }) => state,
      app: (state = { preferences: { beta: { 'mock-server': true } } }) => state
    }
  });
  const runCommand = jest.fn();
  render(
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <HotkeysContext.Provider value={{ runCommand }}>
          <ModuleList {...props} />
        </HotkeysContext.Provider>
      </ThemeProvider>
    </Provider>
  );
  return runCommand;
};

describe('ModuleList', () => {
  it('names the modules in order', () => {
    renderNav({ uid: 'r1', collectionUid: 'c1', type: 'http-request' });
    const labels = screen.getAllByRole('button').map((button) => button.textContent);
    expect(labels).toEqual(['Requests', 'Journey', 'Environments', 'Specification', 'Simulator', 'Runs', 'Git']);
  });

  it('marks the module of the active tab', () => {
    renderNav({ uid: 'env', collectionUid: 'c1', type: 'environment-settings' });
    expect(screen.getByTestId('module-nav-environments')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('module-nav-requests')).not.toHaveAttribute('aria-current');
  });

  it('runs the module command and names its shortcut', () => {
    const runCommand = renderNav({ uid: 'r1', collectionUid: 'c1', type: 'http-request' });
    const git = screen.getByTestId('module-nav-git');
    expect(git).toHaveAttribute('title', 'Show Git (Alt+6)');
    fireEvent.click(git);
    expect(runCommand).toHaveBeenCalledWith('modules.git');
  });

  it('says beside each module how it is, and only the names in the title bar', () => {
    const request = { uid: 'r1', collectionUid: 'c1', type: 'http-request' };
    const collection = {
      uid: 'c1',
      items: [],
      environments: [{ uid: 'e1', name: 'Local', variables: [] }],
      activeEnvironmentUid: 'e1',
      runnerResult: { info: { status: 'ended' }, items: [{ status: 'completed', testStatus: 'pass' }, { status: 'completed', testStatus: 'fail' }] }
    };
    renderNav(request, { collection });
    expect(screen.getByTestId('module-fact-environments')).toHaveTextContent('Local');
    expect(screen.getByTestId('module-fact-runner')).toHaveTextContent('1 failed');

    cleanup();
    renderNav(request, { collection, inline: true });
    expect(screen.queryByTestId('module-fact-environments')).not.toBeInTheDocument();
  });
});
