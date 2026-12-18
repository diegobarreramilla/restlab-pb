import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import ServerLogs from './index';

const collection = { uid: 'c1', pathname: '/collections/api' };

const renderLogs = (serverLogs) => render(
  <ThemeProvider theme={themes.light}>
    <ServerLogs item={{ uid: 'r1', serverLogs }} collection={collection} />
  </ThemeProvider>
);

const done = (overrides) => ({ requestUid: 'q1', status: 'done', lines: [], truncated: false, error: null, matchedCount: 0, ...overrides });

describe('ServerLogs', () => {
  beforeEach(() => {
    window.ipcRenderer = { invoke: jest.fn() };
  });

  it('says it is reading while the lines are on their way', () => {
    renderLogs({ requestUid: 'q1', status: 'collecting', lines: [] });
    expect(screen.getByTestId('server-logs-collecting')).toHaveTextContent('Reading what the server logged');
  });

  it('explains a failure in words', () => {
    renderLogs(done({ error: 'docker-not-running' }));
    expect(screen.getByTestId('server-logs-error')).toHaveTextContent('Docker is not running.');
  });

  it('says when the server wrote nothing', () => {
    renderLogs(done());
    expect(screen.getByTestId('server-logs-empty')).toBeInTheDocument();
  });

  it('marks error lines and says the lines were picked by time', () => {
    renderLogs(done({ lines: [{ time: 1, stream: 'stdout', text: 'GET /users 500' }, { time: 2, stream: 'stderr', text: 'Error: boom' }] }));
    const lines = screen.getAllByTestId('server-logs-line');
    expect(lines).toHaveLength(2);
    expect(lines[0]).not.toHaveClass('is-error');
    expect(lines[1]).toHaveClass('is-error');
    expect(screen.getByText(/Other requests answered at the same time may appear too/)).toBeInTheDocument();
  });

  it('shows only the lines of this request until asked for all of them', () => {
    renderLogs(done({ matchedCount: 1, lines: [{ time: 1, text: 'other', matched: false }, { time: 2, text: 'GET /users q1', matched: true }] }));
    expect(screen.getAllByTestId('server-logs-line')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('server-logs-only-request'));
    expect(screen.getAllByTestId('server-logs-line')).toHaveLength(2);
  });

  it('opens the folder of a code location the project has, and does nothing for one it lacks', async () => {
    window.ipcRenderer.invoke.mockImplementation((channel, params) => {
      if (channel === 'renderer:server-logs:locate') return Promise.resolve(params.reportedPath.includes('users') ? '/home/me/api/src/users.js' : null);
      return Promise.resolve();
    });
    renderLogs(done({ lines: [{ time: 1, text: '    at getUser (/app/src/users.js:42:7)' }, { time: 2, text: '    at other (/app/src/gone.js:1:1)' }] }));

    const [found, missing] = screen.getAllByTestId('server-logs-location');
    fireEvent.click(found);
    await waitFor(() => expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:show-in-folder', '/home/me/api/src/users.js'));
    expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:server-logs:locate', { collectionPath: '/collections/api', reportedPath: '/app/src/users.js' });

    window.ipcRenderer.invoke.mockClear();
    fireEvent.click(missing);
    await waitFor(() => expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:server-logs:locate', expect.anything()));
    expect(window.ipcRenderer.invoke).not.toHaveBeenCalledWith('renderer:show-in-folder', expect.anything());
  });
});
