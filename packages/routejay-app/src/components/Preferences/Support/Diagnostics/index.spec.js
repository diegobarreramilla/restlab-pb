import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import Diagnostics from './index';

jest.mock('utils/common/ipc', () => ({ callIpc: jest.fn() }));
const { callIpc } = jest.requireMock('utils/common/ipc');

describe('Diagnostics', () => {
  it('shows the text before copying exactly that text', async () => {
    const writeText = jest.fn().mockResolvedValue();
    Object.assign(navigator, { clipboard: { writeText } });
    callIpc.mockResolvedValue('Routejay 1.0.0\nSystem: linux');
    render(
      <ThemeProvider theme={themes.light}>
        <Diagnostics />
      </ThemeProvider>
    );
    expect(callIpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('support-diagnostics-show'));
    expect(await screen.findByTestId('support-diagnostics-text')).toHaveTextContent('Routejay 1.0.0');
    expect(callIpc).toHaveBeenCalledWith('renderer:diagnostics:get');
    fireEvent.click(screen.getByTestId('support-diagnostics-copy'));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('Routejay 1.0.0\nSystem: linux'));
  });
});
