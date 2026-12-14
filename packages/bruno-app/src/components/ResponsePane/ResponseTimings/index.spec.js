import React from 'react';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'providers/Theme';
import ResponseTimings from './index';

const at = (ms, phase) => ({ timestamp: new Date(1_000_000 + ms).toISOString(), type: 'info', message: '', phase });

const renderTimings = (timeline) => render(
  <ThemeProvider>
    <ResponseTimings timeline={timeline} />
  </ThemeProvider>
);

describe('ResponseTimings', () => {
  it('names every phase with its time for assistive technology', () => {
    renderTimings([at(0, 'start'), at(8, 'dns'), at(20, 'connected'), at(120, 'headers'), at(150, 'complete')]);
    expect(screen.getByRole('img')).toHaveAccessibleName('dns 8 ms, connect 12 ms, wait 100 ms, download 30 ms');
    expect(screen.getByTestId('response-timing-wait')).toHaveTextContent('wait 100');
  });

  it('shows nothing when the timeline has no finished hop', () => {
    renderTimings([at(0, 'start')]);
    expect(screen.queryByTestId('response-timings')).toBeNull();
  });
});
