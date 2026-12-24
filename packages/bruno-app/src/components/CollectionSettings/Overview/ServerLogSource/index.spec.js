import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import ServerLogSource from './index';

jest.mock('react-hot-toast', () => ({ error: jest.fn(), success: jest.fn() }));

// The hook keeps answers per collection path for the whole renderer, so each test uses its own path.
let pathCounter = 0;
const nextCollection = () => ({ uid: `c${++pathCounter}`, pathname: `/collections/api-${pathCounter}` });

const renderSource = (collection) => {
  render(
    <ThemeProvider theme={themes.light}>
      <ServerLogSource collection={collection} />
    </ThemeProvider>
  );
};

const mockMain = (initialSource, containersAnswer = { containers: [{ name: 'api', ports: [8080] }, { name: 'db', ports: [] }], error: null }) => {
  let source = initialSource;
  window.ipcRenderer = {
    invoke: jest.fn((channel, params) => {
      if (channel === 'renderer:server-logs:get-source') return Promise.resolve(source);
      if (channel === 'renderer:server-logs:set-source') {
        source = params.source;
        return Promise.resolve(source);
      }
      if (channel === 'renderer:server-logs:choose-file') {
        source = { type: 'file', path: '/var/log/api.log', requestIdHeader: params.requestIdHeader };
        return Promise.resolve(source);
      }
      if (channel === 'renderer:server-logs:list-containers') return Promise.resolve(containersAnswer);
      return Promise.resolve();
    })
  };
};

describe('ServerLogSource', () => {
  it('offers a container from the ones Docker is running, and saves the one chosen', async () => {
    mockMain(null);
    const collection = nextCollection();
    renderSource(collection);

    fireEvent.click(await screen.findByTestId('server-logs-setup'));
    fireEvent.click(screen.getByTestId('server-logs-choose-docker'));
    const containers = await screen.findAllByTestId('server-logs-container');
    expect(containers.map((button) => button.textContent)).toEqual(['api', 'db']);

    fireEvent.click(containers[0]);
    await waitFor(() => expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:server-logs:set-source', {
      collectionPath: collection.pathname,
      source: { type: 'docker', container: 'api', requestIdHeader: false }
    }));
    expect(await screen.findByTestId('server-logs-summary')).toHaveTextContent('container api');
  });

  it('says why it cannot list containers', async () => {
    mockMain(null, { containers: [], error: 'docker-permission-denied' });
    renderSource(nextCollection());

    fireEvent.click(await screen.findByTestId('server-logs-setup'));
    fireEvent.click(screen.getByTestId('server-logs-choose-docker'));
    await waitFor(() => expect(screen.getByTestId('server-logs-containers')).toHaveTextContent('your user has no permission'));
  });

  it('lets the main process pick the log file, and shows it', async () => {
    mockMain(null);
    const collection = nextCollection();
    renderSource(collection);

    fireEvent.click(await screen.findByTestId('server-logs-setup'));
    fireEvent.click(screen.getByTestId('server-logs-choose-file'));
    await waitFor(() => expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:server-logs:choose-file', {
      collectionPath: collection.pathname,
      requestIdHeader: false
    }));
    expect(await screen.findByTestId('server-logs-summary')).toHaveTextContent('file api.log');
  });

  it('switches the request id on and removes the source', async () => {
    mockMain({ type: 'docker', container: 'api', requestIdHeader: false });
    const collection = nextCollection();
    renderSource(collection);

    fireEvent.click(await screen.findByTestId('server-logs-toggle'));
    fireEvent.click(screen.getByTestId('server-logs-request-id'));
    await waitFor(() => expect(window.ipcRenderer.invoke).toHaveBeenCalledWith('renderer:server-logs:set-source', {
      collectionPath: collection.pathname,
      source: { type: 'docker', container: 'api', requestIdHeader: true }
    }));

    fireEvent.click(screen.getByTestId('server-logs-remove'));
    expect(await screen.findByTestId('server-logs-setup')).toBeInTheDocument();
  });
});
