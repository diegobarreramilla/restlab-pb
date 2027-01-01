import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'providers/Theme';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { callIpc } from 'utils/common/ipc';
import { sendRequest } from 'providers/ReduxStore/slices/collections/actions';
import ServerErrorDetails from './index';

jest.mock('utils/common/ipc', () => ({ callIpc: jest.fn() }));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({ sendRequest: jest.fn(() => () => Promise.resolve()) }));

// No linked project, so what goes with one does not show.
window.ipcRenderer = { invoke: async () => ({ projectPath: null }), on: jest.fn(), send: jest.fn() };

let nextPath = 0;

const renderDetails = (item, { source = null } = {}) => {
  callIpc.mockImplementation(async (channel, params) => {
    if (channel === 'renderer:server-logs:get-source') return source;
    if (channel === 'renderer:server-logs:set-source') return params.source;
    if (channel === 'renderer:server-logs:list-containers') {
      return { containers: [{ name: 'db', ports: [5432] }, { name: 'shop-api', ports: [8080] }], error: null };
    }
    return true;
  });
  // The source is remembered per collection path, so each test uses its own.
  nextPath += 1;
  const collection = { uid: 'col-1', pathname: `/collections/${nextPath}` };
  const dispatched = [];
  const store = configureStore({ reducer: (state = { codeTrace: { ports: {}, sends: {} } }, action) => {
    dispatched.push(action); return state;
  } });
  const view = (current) => (
    <Provider store={store}><ThemeProvider><ServerErrorDetails item={current} collection={collection} /></ThemeProvider></Provider>
  );
  const { rerender } = render(view(item));
  return { collection, dispatched, update: (next) => rerender(view(next)) };
};

const failed = (overrides = {}) => ({
  uid: 'req-1',
  requestUid: 'run-1',
  requestSent: { url: 'http://localhost:8080/orders' },
  response: { status: 500, headers: {}, data: { error: 'internal' } },
  ...overrides
});

const docker = { type: 'docker', container: 'shop-api', requestIdHeader: false };

describe('ServerErrorDetails', () => {
  it('offers to connect the logs, with the container of that port first, and then to send again', async () => {
    renderDetails(failed());

    fireEvent.click(await screen.findByTestId('server-error-connect'));
    fireEvent.click(screen.getByTestId('server-error-choose-docker'));
    const containers = await screen.findAllByTestId('server-logs-container');
    expect(containers.map((container) => container.textContent)).toEqual(['shop-api · answers on port 8080', 'db']);

    fireEvent.click(containers[0]);
    const again = await screen.findByTestId('server-error-send-again');
    expect(screen.queryByTestId('server-error-choose-docker')).not.toBeInTheDocument();
    fireEvent.click(again.querySelector('button'));
    expect(sendRequest).toHaveBeenCalledWith(expect.objectContaining({ uid: 'req-1' }), 'col-1');
  });

  it('shows the error the server logged and opens the line of code it came from', async () => {
    const serverLogs = {
      status: 'done',
      matchedCount: 0,
      lines: [{ text: 'GET /orders' }, { text: 'TypeError: stock is undefined' }, { text: '    at sell (/app/src/stock.js:8:3)' }]
    };
    const { collection, dispatched } = renderDetails(failed({ serverLogs }), { source: docker });

    expect(await screen.findByTestId('server-error-cause')).toHaveTextContent('TypeError: stock is undefined');
    fireEvent.click(screen.getByTestId('server-error-location'));
    expect(callIpc).toHaveBeenCalledWith('renderer:server-logs:open-location', { collectionPath: collection.pathname, reportedPath: '/app/src/stock.js' });

    expect(screen.getByTestId('server-error-see-lines')).toHaveTextContent('See the 3 lines it logged');
    fireEvent.click(screen.getByTestId('server-error-see-lines'));
    expect(dispatched).toContainEqual(expect.objectContaining({ payload: { uid: 'req-1', responsePaneTab: 'server' } }));
  });

  it('says when the server logged nothing, and lets the user choose another source', async () => {
    renderDetails(failed({ serverLogs: { status: 'done', matchedCount: 0, lines: [] } }), { source: docker });

    expect(await screen.findByTestId('server-error-no-logs')).toHaveTextContent('The server wrote nothing to container shop-api while failing.');
    fireEvent.click(screen.getByTestId('server-error-change-source'));
    expect(screen.getByTestId('server-error-choose-file')).toBeInTheDocument();
  });

  it('reads the error in the answer, and gives the request id when the logs say nothing', async () => {
    renderDetails(failed({ response: { status: 500, headers: { 'x-request-id': 'r-42' }, data: 'Error: boom\n    at run (/app/a.js:1:2)' } }));

    expect(await screen.findByTestId('server-error-cause')).toHaveTextContent('Error: boom');
    expect(screen.getByTestId('server-error-request-id')).toHaveTextContent('r-42');
  });

  it('survives an item whose response was cleared', async () => {
    const { update } = renderDetails(failed());
    await screen.findByTestId('server-error-connect');
    update({ uid: 'req-1' });
    await waitFor(() => expect(screen.getByTestId('server-error-connect')).toBeInTheDocument());
  });
});
