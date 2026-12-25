import '@testing-library/jest-dom';
import React from 'react';
import { render, waitFor, act } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

jest.mock('ui/MenuDropdown', () => ({ children }) => <div>{children}</div>);
jest.mock('ui/ActionIcon', () => ({ children, onClick, label }) => (
  <button onClick={onClick} aria-label={label}>{children}</button>
));
jest.mock('components/ResponsePane/ResponseLayoutToggle', () => () => null);
jest.mock('./AgentConnect', () => () => null);
jest.mock('./ThemeDropdown', () => ({ children }) => <div>{children}</div>);
jest.mock('hooks/useKeybindingDisplayText', () => () => () => 'Ctrl K');

import { HotkeysContext } from 'providers/Hotkeys';
import AppTitleBar from './index';

const theme = {
  text: '#333',
  sidebar: {
    bg: '#fff',
    color: '#333',
    muted: '#888',
    collection: { item: { hoverBg: '#eee' } }
  },
  dropdown: { color: '#333', mutedText: '#888', hoverBg: '#eee' }
};

const mockStore = configureStore({
  reducer: {
    workspaces: (state = { workspaces: [], activeWorkspaceUid: null }) => state,
    app: (state = { preferences: {}, sidebarCollapsed: false }) => state,
    logs: (state = { isConsoleOpen: false }) => state,
    tabs: (state = { tabs: [], activeTabUid: null }) => state
  }
});

const renderWithProviders = () => render(
  <Provider store={mockStore}>
    <ThemeProvider theme={theme}>
      <HotkeysContext.Provider value={{ runCommand: jest.fn() }}>
        <AppTitleBar />
      </HotkeysContext.Provider>
    </ThemeProvider>
  </Provider>
);

const getTitleBar = (container) => container.querySelector('.app-titlebar');

// The main process answers null when it cannot tell whether the system has a default route.
const mockInvokeWithFullscreen = (isFullScreen) => jest.fn((channel) => {
  if (channel === 'renderer:window-is-fullscreen') return Promise.resolve(isFullScreen);
  if (channel === 'renderer:get-has-default-route') return Promise.resolve(null);
  return Promise.resolve(false);
});

describe('AppTitleBar — fullscreen state sync', () => {
  let ipcListeners;

  beforeEach(() => {
    ipcListeners = {};
    window.ipcRenderer = {
      invoke: mockInvokeWithFullscreen(false),
      send: jest.fn(),
      on: jest.fn((channel, cb) => {
        ipcListeners[channel] = cb;
        return jest.fn();
      })
    };
  });

  afterEach(() => {
    delete window.ipcRenderer;
  });

  describe('initial state on mount', () => {
    it('should query the main process for current fullscreen state', async () => {
      renderWithProviders();
      await waitFor(() => {
        expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:window-is-fullscreen');
      });
    });

    it('should apply fullscreen class when window is already fullscreen at mount', async () => {
      window.ipcRenderer.invoke = mockInvokeWithFullscreen(true);

      const { container } = renderWithProviders();

      await waitFor(() => {
        expect(getTitleBar(container)).toHaveClass('fullscreen');
      });
    });

    it('should not apply fullscreen class when window is windowed at mount', async () => {
      const { container } = renderWithProviders();

      await waitFor(() => {
        expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:window-is-fullscreen');
      });
      expect(getTitleBar(container)).not.toHaveClass('fullscreen');
    });
  });

  describe('fullscreen transitions after mount', () => {
    it('should add fullscreen class on main:enter-full-screen event', async () => {
      const { container } = renderWithProviders();

      await waitFor(() => {
        expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:window-is-fullscreen');
      });

      act(() => {
        ipcListeners['main:enter-full-screen']();
      });

      expect(getTitleBar(container)).toHaveClass('fullscreen');
    });

    it('should remove fullscreen class on main:leave-full-screen event', async () => {
      window.ipcRenderer.invoke = mockInvokeWithFullscreen(true);

      const { container } = renderWithProviders();

      await waitFor(() => {
        expect(getTitleBar(container)).toHaveClass('fullscreen');
      });

      act(() => {
        ipcListeners['main:leave-full-screen']();
      });

      expect(getTitleBar(container)).not.toHaveClass('fullscreen');
    });
  });
});
