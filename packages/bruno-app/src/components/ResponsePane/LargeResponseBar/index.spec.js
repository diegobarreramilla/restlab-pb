import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import toast from 'react-hot-toast';
import LargeResponseBar from './index';

jest.mock('react-hot-toast', () => ({ success: jest.fn(), error: jest.fn() }));

const MB = 1024 * 1024;
const loaded = { pathname: '/c/req.bru', requestSent: { url: 'https://example.com/report' }, response: { dataBuffer: 'e30=' } };
const stored = { ...loaded, response: { data: null, dataBuffer: null, size: 60 * MB, storedRequestUid: 'run-1' } };

const renderBar = (props) => {
  const onShowAll = jest.fn();
  render(<ThemeProvider theme={themes.light}><LargeResponseBar onShowAll={onShowAll} {...props} /></ThemeProvider>);
  return onShowAll;
};

describe('LargeResponseBar', () => {
  beforeEach(() => {
    window.ipcRenderer = { invoke: jest.fn().mockResolvedValue({ success: true }) };
  });

  afterEach(() => {
    delete window.ipcRenderer;
    jest.clearAllMocks();
  });

  it('says how much is on screen and shows the rest when asked', () => {
    const onShowAll = renderBar({ item: loaded, responseSize: 14 * MB, shownBytes: MB });
    expect(screen.getByTestId('large-response-bar')).toHaveTextContent('Showing the first 1MB of 14.0MB.');
    fireEvent.click(screen.getByTestId('large-response-show-all'));
    expect(onShowAll).toHaveBeenCalled();
  });

  it('does not offer to draw a response over the limit', () => {
    renderBar({ item: loaded, responseSize: 60 * MB, shownBytes: MB });
    expect(screen.queryByTestId('large-response-show-all')).not.toBeInTheDocument();
    expect(screen.getByTestId('large-response-download')).toBeInTheDocument();
  });

  it('saves a body kept in the main process', async () => {
    renderBar({ item: stored, responseSize: 60 * MB, shownBytes: null });
    fireEvent.click(screen.getByTestId('large-response-download'));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:save-response-to-file', stored.response, stored.requestSent.url, stored.pathname);
  });

  it('offers no file when there is nothing to save', () => {
    renderBar({ item: { ...stored, response: { size: 60 * MB } }, responseSize: 60 * MB, shownBytes: null });
    expect(screen.queryByTestId('large-response-download')).not.toBeInTheDocument();
  });
});
