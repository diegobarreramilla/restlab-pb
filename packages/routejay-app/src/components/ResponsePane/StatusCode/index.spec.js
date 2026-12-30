import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'providers/Theme';
import StatusCode from './index';

const renderStatus = (status) => render(
  <ThemeProvider>
    <StatusCode status={status} />
  </ThemeProvider>
);

describe('StatusCode', () => {
  it.each([
    [201, 'text-ok'],
    [404, 'text-error'],
    [503, 'text-error']
  ])('marks %i with %s', (status, className) => {
    renderStatus(status);
    expect(screen.getByTestId('response-status-code')).toHaveClass(className);
  });

  it('leaves redirects neutral', () => {
    renderStatus(302);
    const element = screen.getByTestId('response-status-code');
    expect(element).not.toHaveClass('text-ok');
    expect(element).not.toHaveClass('text-error');
  });
});
