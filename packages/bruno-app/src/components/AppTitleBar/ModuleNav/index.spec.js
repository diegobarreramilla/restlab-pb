import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { HotkeysContext } from 'providers/Hotkeys';
import ModuleNav from './index';

jest.mock('components/RequestTabPanel/moduleScreens', () => ({ preloadModuleScreens: jest.fn() }));

beforeAll(() => {
  global.requestIdleCallback = (callback) => setTimeout(callback, 0);
  global.cancelIdleCallback = (handle) => clearTimeout(handle);
});

const renderNav = (activeTab) => {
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
      <HotkeysContext.Provider value={{ runCommand }}>
        <ModuleNav />
      </HotkeysContext.Provider>
    </Provider>
  );
  return runCommand;
};

describe('ModuleNav', () => {
  it('names the modules in order', () => {
    renderNav({ uid: 'r1', collectionUid: 'c1', type: 'http-request' });
    const labels = screen.getAllByRole('button').map((button) => button.textContent);
    expect(labels).toEqual(['Requests', 'Environments', 'Specification', 'Simulator', 'Runs', 'Git']);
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
});
