import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { useDispatch, useSelector } from 'react-redux';
import useGitCurrentBranch from 'hooks/useGitCurrentBranch';
import { HotkeysContext } from 'providers/Hotkeys';
import StatusBar from './index';

jest.mock('react-redux', () => ({ useDispatch: jest.fn(), useSelector: jest.fn() }));
jest.mock('hooks/useGitCurrentBranch', () => jest.fn());
jest.mock('components/Cookies', () => () => <div data-testid="cookies-modal" />);
jest.mock('providers/App', () => ({ useApp: () => ({ version: '1.2.3' }) }));
jest.mock('providers/Theme', () => ({
  useTheme: () => ({
    displayedTheme: 'dark',
    themeVariantLight: 'paper',
    themeVariantDark: 'graphite',
    themeOptions: { light: [{ id: 'paper', name: 'Papel' }], dark: [{ id: 'graphite', name: 'Grafito' }] }
  })
}));

const theme = {
  sidebar: { bg: '#111' },
  statusBar: { border: '#222', color: '#888' },
  colors: { text: { danger: '#f00' } }
};

const collection = {
  uid: 'c1',
  pathname: '/work/shop',
  activeEnvironmentUid: 'e2',
  environments: [{ uid: 'e1', name: 'local' }, { uid: 'e2', name: 'staging' }]
};

const renderStatusBar = ({ collections = [collection], activeCollectionUid = 'c1', general = {}, appearance = {}, logs = [] } = {}) => {
  const runCommand = jest.fn();
  useSelector.mockImplementation((selector) => selector({
    tabs: { tabs: [{ uid: 't1', collectionUid: activeCollectionUid }], activeTabUid: 't1' },
    collections: { collections },
    logs: { logs },
    app: { preferences: { general, appearance } }
  }));
  render(
    <ThemeProvider theme={theme}>
      <HotkeysContext.Provider value={{ runCommand }}>
        <StatusBar />
      </HotkeysContext.Provider>
    </ThemeProvider>
  );
  return { runCommand };
};

describe('StatusBar segments', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDispatch.mockReturnValue(jest.fn());
    useGitCurrentBranch.mockReturnValue('main');
  });

  it('shows the branch, the environment, the look and the version', () => {
    renderStatusBar();

    expect(useGitCurrentBranch).toHaveBeenCalledWith('/work/shop');
    expect(screen.getByTestId('status-branch')).toHaveTextContent('main');
    expect(screen.getByTestId('status-environment')).toHaveTextContent('staging');
    expect(screen.getByTestId('status-theme')).toHaveTextContent('Grafito · Mosaico');
    expect(screen.getByTestId('status-version')).toHaveTextContent('v1.2.3');
    expect(screen.queryByTestId('status-strict-network')).not.toBeInTheDocument();
  });

  it('leaves out the branch outside a repository and names a missing environment', () => {
    useGitCurrentBranch.mockReturnValue(null);
    renderStatusBar({ collections: [{ ...collection, activeEnvironmentUid: null }] });

    expect(screen.queryByTestId('status-branch')).not.toBeInTheDocument();
    expect(screen.getByTestId('status-environment')).toHaveTextContent('No environment');
  });

  it('has no collection segments without an open collection', () => {
    useGitCurrentBranch.mockReturnValue(null);
    renderStatusBar({ activeCollectionUid: 'missing' });

    expect(useGitCurrentBranch).toHaveBeenCalledWith(undefined);
    expect(screen.queryByTestId('status-environment')).not.toBeInTheDocument();
  });

  it('says when the network is strict and when the look is classic', () => {
    renderStatusBar({ general: { strictNetwork: true }, appearance: { mosaico: false } });

    expect(screen.getByTestId('status-strict-network')).toHaveTextContent('Strict network · this machine only');
    expect(screen.getByTestId('status-theme')).toHaveTextContent('Grafito · Classic');
  });

  it('opens Preferences through the command registry and counts errors on Dev Tools', () => {
    const { runCommand } = renderStatusBar({ logs: [{ type: 'error' }, { type: 'log' }, { type: 'error' }] });

    fireEvent.click(screen.getByRole('button', { name: 'Open Preferences' }));
    expect(runCommand).toHaveBeenCalledWith('preferences.open');
    expect(screen.getByRole('button', { name: 'Open Dev Tools (2 errors)' })).toBeInTheDocument();
  });

  it('opens the cookies', () => {
    renderStatusBar();

    fireEvent.click(screen.getByRole('button', { name: 'Open Cookies' }));
    expect(screen.getByTestId('cookies-modal')).toBeInTheDocument();
  });
});
