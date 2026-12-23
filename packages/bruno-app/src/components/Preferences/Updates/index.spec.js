import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import Updates from './index';

jest.mock('utils/common/ipc', () => ({ callIpc: jest.fn() }));
jest.mock('components/MarkDown', () => ({ content }) => <div data-testid="release-notes">{content}</div>);

const { callIpc } = jest.requireMock('utils/common/ipc');

const RELEASE = { version: '1.1.0', name: 'RestLab 1.1.0', publishedAt: '2027-01-10T10:00:00Z', notes: '## Fixed', url: 'https://github.com/diegobarreramilla/restlab/releases/tag/v1.1.0', security: false };

const renderPane = () => render(
  <ThemeProvider theme={themes.light}>
    <Updates />
  </ThemeProvider>
);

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
    callIpc.mockResolvedValue({ currentVersion: '1.0.0', mustUpdate: false, releases: [{ ...RELEASE, version: '1.2.0', name: 'RestLab 1.2.0', security: true }, RELEASE] });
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
});
