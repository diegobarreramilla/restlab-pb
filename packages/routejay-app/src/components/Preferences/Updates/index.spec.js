import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import themes from 'themes/index';
import Updates from './index';

jest.mock('utils/common/ipc', () => ({ callIpc: jest.fn() }));
jest.mock('providers/ReduxStore/slices/app', () => ({ savePreferences: jest.fn(() => () => Promise.resolve()) }));
jest.mock('components/MarkDown', () => ({ content }) => <div data-testid="release-notes">{content}</div>);

const { callIpc } = jest.requireMock('utils/common/ipc');
const { savePreferences } = jest.requireMock('providers/ReduxStore/slices/app');

const RELEASE = { version: '1.1.0', name: 'Routejay 1.1.0', publishedAt: '2027-01-10T10:00:00Z', notes: '## Fixed', url: 'https://github.com/diegobarreramilla/routejay-pb/releases/tag/v1.1.0', security: false };

const renderPane = ({ updateStatus = null, automatic = true } = {}) => {
  const store = configureStore({ reducer: { app: () => ({ preferences: { updates: { automatic } }, updateStatus }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={themes.light}>
        <Updates />
      </ThemeProvider>
    </Provider>
  );
};

describe('Updates preferences', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.ipcRenderer = { openExternal: jest.fn() };
  });

  afterEach(() => {
    delete window.ipcRenderer;
  });

  it('connects to nothing until the user asks', () => {
    renderPane();
    expect(screen.getByText('Installed version: 1.0.0')).toBeInTheDocument();
    expect(callIpc).not.toHaveBeenCalled();
  });

  it('lists the newer versions with their notes and offers the newest one', async () => {
    callIpc.mockResolvedValue({ currentVersion: '1.0.0', mustUpdate: false, releases: [{ ...RELEASE, version: '1.2.0', name: 'Routejay 1.2.0', security: true }, RELEASE] });
    renderPane();
    fireEvent.click(screen.getByTestId('updates-check'));

    expect(await screen.findAllByTestId('updates-release')).toHaveLength(2);
    expect(callIpc).toHaveBeenCalledWith('renderer:updates:check');
    expect(screen.getAllByTestId('updates-security')).toHaveLength(1);
    expect(screen.queryByTestId('updates-must-update')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('updates-download'));
    expect(screen.getByTestId('updates-download')).toHaveTextContent('Download 1.2.0');
    expect(window.ipcRenderer.openExternal).toHaveBeenCalledWith(RELEASE.url);
  });

  it('warns when the installed version must be replaced', async () => {
    callIpc.mockResolvedValue({ currentVersion: '1.0.0', mustUpdate: true, releases: [{ ...RELEASE, security: true }] });
    renderPane();
    fireEvent.click(screen.getByTestId('updates-check'));
    expect(await screen.findByTestId('updates-must-update')).toBeInTheDocument();
  });

  it('says so when the version is the latest', async () => {
    callIpc.mockResolvedValue({ currentVersion: '1.0.0', mustUpdate: false, releases: [] });
    renderPane();
    fireEvent.click(screen.getByTestId('updates-check'));
    expect(await screen.findByTestId('updates-up-to-date')).toHaveTextContent('You have the latest version.');
  });

  it('explains a check refused by strict network mode', async () => {
    callIpc.mockRejectedValue(new Error('Error invoking remote method \'renderer:updates:check\': Error: STRICT_NETWORK'));
    renderPane();
    fireEvent.click(screen.getByTestId('updates-check'));
    expect(await screen.findByTestId('updates-error')).toHaveTextContent('Strict network mode is on');
  });

  it('turns automatic updates off and on', () => {
    renderPane({ automatic: true });
    const box = screen.getByTestId('updates-automatic');
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect(savePreferences).toHaveBeenCalledWith({ updates: { automatic: false } });
  });

  it('offers to install a downloaded update now, or to postpone or skip it', () => {
    renderPane({ updateStatus: { state: 'ready', inPlace: true, update: { version: '1.1.0', mandatory: false } } });
    expect(screen.getByTestId('updates-current')).toHaveTextContent('Version 1.1.0 is ready');
    fireEvent.click(screen.getByTestId('updates-install-now'));
    expect(callIpc).toHaveBeenCalledWith('renderer:updates:install-now');
    fireEvent.click(screen.getByTestId('updates-postpone'));
    expect(callIpc).toHaveBeenCalledWith('renderer:updates:postpone');
    fireEvent.click(screen.getByTestId('updates-skip'));
    expect(callIpc).toHaveBeenCalledWith('renderer:updates:skip');
  });

  it('gives no way to postpone or skip a security update', () => {
    callIpc.mockResolvedValue(true);
    renderPane({ updateStatus: { state: 'ready', inPlace: true, update: { version: '1.0.1', mandatory: true } } });
    expect(screen.getByTestId('updates-install-now')).toBeInTheDocument();
    expect(screen.queryByTestId('updates-postpone')).not.toBeInTheDocument();
    expect(screen.queryByTestId('updates-skip')).not.toBeInTheDocument();
  });

  it('sends to the download page a security update this copy cannot install', () => {
    renderPane({ updateStatus: { state: 'available', inPlace: false, update: { version: '1.0.1', mandatory: true, url: RELEASE.url } } });
    fireEvent.click(screen.getByTestId('updates-open-download'));
    expect(window.ipcRenderer.openExternal).toHaveBeenCalledWith(RELEASE.url);
  });

  it('downloads and installs a version chosen by hand where the app can replace itself', async () => {
    callIpc.mockResolvedValue({ currentVersion: '1.0.0', mustUpdate: false, releases: [RELEASE] });
    renderPane({ updateStatus: { state: 'idle', inPlace: true, update: null } });
    fireEvent.click(screen.getByTestId('updates-check'));
    const button = await screen.findByTestId('updates-download');
    expect(button).toHaveTextContent('Download and install 1.1.0');
    fireEvent.click(button);
    expect(callIpc).toHaveBeenCalledWith('renderer:updates:download', '1.1.0');
  });
});
