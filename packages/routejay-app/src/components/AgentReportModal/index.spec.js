import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import toast from 'react-hot-toast';
import AgentReportModal from './index';

jest.mock('react-hot-toast', () => ({ error: jest.fn(), success: jest.fn() }));

const report = { text: '# Request to look at: shop / user\n  Authorization: <redacted>', hidden: 1 };

const renderModal = (onClose = jest.fn()) => {
  render(
    <ThemeProvider theme={themes.light}>
      <AgentReportModal report={report} requestName="user" onClose={onClose} />
    </ThemeProvider>
  );
  return onClose;
};

describe('AgentReportModal', () => {
  beforeEach(() => {
    window.ipcRenderer = { invoke: jest.fn() };
    Object.assign(navigator, { clipboard: { writeText: jest.fn().mockResolvedValue() } });
    toast.success.mockClear();
    toast.error.mockClear();
  });

  it('shows exactly what will be copied, with the hidden values marked', () => {
    renderModal();
    expect(screen.getByTestId('agent-report-text')).toHaveTextContent('# Request to look at: shop / user Authorization: <redacted>');
    expect(screen.getByTestId('agent-report-text').querySelector('mark')).toHaveTextContent('<redacted>');
    expect(screen.getByTestId('agent-report-hidden')).toHaveTextContent('Secret values were hidden in 1 place.');
  });

  it('copies the text and closes', async () => {
    const onClose = renderModal();
    fireEvent.click(screen.getByTestId('agent-report-submit-btn'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(report.text);
    expect(toast.success).toHaveBeenCalledWith('Copied for your agent');
  });

  it('saves through the main process, and stays open when the dialog is cancelled', async () => {
    window.ipcRenderer.invoke.mockResolvedValueOnce({ saved: false }).mockResolvedValueOnce({ saved: true });
    const onClose = renderModal();

    fireEvent.click(screen.getByTestId('agent-report-save'));
    await waitFor(() => expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:agent-report:save', { text: report.text, requestName: 'user' }));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('agent-report-save'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('does not copy when Enter is pressed on the save button', () => {
    renderModal();
    fireEvent.keyDown(screen.getByTestId('agent-report-save'), { key: 'Enter', keyCode: 13 });
    expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('copies on Enter anywhere else in the dialog', async () => {
    const onClose = renderModal();
    fireEvent.keyDown(screen.getByTestId('agent-report-text'), { key: 'Enter', keyCode: 13 });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(report.text);
  });
});
