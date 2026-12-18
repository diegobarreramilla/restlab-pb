import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { ThemeProvider } from 'providers/Theme';
import tabsReducer from 'providers/ReduxStore/slices/tabs';
import globalEnvironmentsReducer from 'providers/ReduxStore/slices/global-environments';
import { explainRequestFailure } from 'utils/request-failures';
import FailureExplanation from './index';

const item = { uid: 'req-1' };
const collection = { uid: 'col-1', name: 'shop', pathname: '/collections/shop' };
const requestTab = { uid: 'req-1', collectionUid: 'col-1', type: 'request', requestPaneTab: 'params' };

const renderExplanation = (input, { tabs = [requestTab], onDismiss, offerAgentReport } = {}) => {
  const store = configureStore({
    reducer: { tabs: tabsReducer, globalEnvironments: globalEnvironmentsReducer },
    preloadedState: { tabs: { tabs, activeTabUid: tabs[0]?.uid ?? null } }
  });
  render(
    <Provider store={store}>
      <ThemeProvider>
        <FailureExplanation explanation={explainRequestFailure(input)} item={item} collection={collection} onDismiss={onDismiss} offerAgentReport={offerAgentReport} />
      </ThemeProvider>
    </Provider>
  );
  return store;
};

describe('FailureExplanation', () => {
  it('shows the explanation and its kind', () => {
    renderExplanation({ error: 'connect ECONNREFUSED 127.0.0.1:3000' });

    const explanation = screen.getByTestId('failure-explanation');
    expect(explanation).toHaveTextContent('Nothing is listening on port 3000 of 127.0.0.1');
    expect(explanation).toHaveAttribute('data-kind', 'connection-refused');
    expect(screen.queryByTestId('failure-explanation-action')).not.toBeInTheDocument();
    expect(screen.queryByTestId('failure-explanation-close')).not.toBeInTheDocument();
  });

  it('opens the Preferences tab for a certificate error', () => {
    const store = renderExplanation({ error: 'certificate has expired' });

    fireEvent.click(screen.getByTestId('failure-explanation-action'));

    expect(store.getState().tabs.tabs.some((tab) => tab.type === 'preferences')).toBe(true);
  });

  it('opens the Auth tab of the request for a 401', () => {
    const store = renderExplanation({ status: 401, headers: {} });

    expect(screen.getByTestId('failure-explanation-action')).toHaveTextContent('Open Auth');
    fireEvent.click(screen.getByTestId('failure-explanation-action'));

    expect(store.getState().tabs.tabs[0].requestPaneTab).toBe('auth');
  });

  it('offers no request action when the request has no tab of its own', () => {
    renderExplanation({ status: 401, headers: {} }, { tabs: [] });

    expect(screen.getByTestId('failure-explanation')).toBeInTheDocument();
    expect(screen.queryByTestId('failure-explanation-action')).not.toBeInTheDocument();
  });

  it('can be dismissed when it is given a way to', () => {
    const onDismiss = jest.fn();
    renderExplanation({ status: 403, headers: {} }, { onDismiss });

    fireEvent.click(screen.getByTestId('failure-explanation-close'));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('offers the package for the user\'s agent, built by the main process, in the request\'s own pane', async () => {
    const realIpc = window.ipcRenderer;
    const invoke = jest.fn((channel) => Promise.resolve(channel === 'renderer:agent-report:build' ? { text: '# Request to look at', hidden: 0 } : null));
    window.ipcRenderer = { ...realIpc, send: jest.fn(), on: jest.fn(() => () => {}), invoke };
    try {
      renderExplanation({ error: 'connect ECONNREFUSED 127.0.0.1:3000' }, { offerAgentReport: true });

      fireEvent.click(screen.getByTestId('failure-explanation-agent'));
      expect(await screen.findByTestId('agent-report-text')).toHaveTextContent('# Request to look at');
      expect(invoke).toHaveBeenCalledWith('renderer:agent-report:build', expect.objectContaining({ collectionPath: '/collections/shop' }));
    } finally {
      window.ipcRenderer = realIpc;
    }
  });

  it('does not offer it elsewhere (a runner result, a timeline entry), even with the request\'s tab open', () => {
    renderExplanation({ error: 'connect ECONNREFUSED 127.0.0.1:3000' });
    expect(screen.queryByTestId('failure-explanation-agent')).not.toBeInTheDocument();
  });
});
