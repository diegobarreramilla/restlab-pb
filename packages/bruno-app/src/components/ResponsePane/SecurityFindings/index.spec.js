import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'providers/Theme';
import { findPassiveSecurityFindings } from 'utils/security-findings';
import SecurityFindings from './index';

const renderFindings = (response, onDismiss = jest.fn()) => render(
  <ThemeProvider>
    <SecurityFindings findings={findPassiveSecurityFindings({ headers: response.headers, body: response.data })} onDismiss={onDismiss} />
  </ThemeProvider>
);

describe('SecurityFindings', () => {
  it('names each leak without showing its value, and can be closed', () => {
    const onDismiss = jest.fn();
    renderFindings({ headers: { Server: 'nginx/1.27.0' }, data: 'Error: boom\n    at getUser (/srv/api/src/users.js:42:7)' }, onDismiss);

    const card = screen.getByTestId('security-findings');
    expect(card).toHaveTextContent('The response includes a stack trace.');
    expect(card).toHaveTextContent('The response reveals an internal server path.');
    expect(card).toHaveTextContent('The response exposes a server or framework version.');
    expect(card).not.toHaveTextContent('nginx/1.27.0');
    expect(card).not.toHaveTextContent('/srv/api');

    fireEvent.click(screen.getByTestId('security-findings-close'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('does not render a card for an ordinary response', () => {
    renderFindings({ headers: {}, data: '{"ok":true}' });
    expect(screen.queryByTestId('security-findings')).not.toBeInTheDocument();
  });
});
