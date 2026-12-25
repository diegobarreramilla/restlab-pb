import '@testing-library/jest-dom';
import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import themes from 'themes/index';
import YourProject from './index';

jest.mock('../ProjectRoutes', () => () => <div data-testid="routes" />);
jest.mock('../CodeDrift', () => () => <div data-testid="drift" />);
jest.mock('../ServerLogSource', () => () => <div data-testid="logs" />);

const renderSection = async (collection) => {
  const actions = [];
  const store = configureStore({ reducer: { seen: (state = {}, action) => {
    actions.push(action); return state;
  } } });
  window.ipcRenderer = { on: jest.fn(() => jest.fn()), invoke: jest.fn(async () => ({ enabled: false, running: false })) };
  await act(async () => {
    render(
      <Provider store={store}>
        <ThemeProvider theme={themes.light}><YourProject collection={collection} /></ThemeProvider>
      </Provider>
    );
  });
  return actions;
};

describe('YourProject', () => {
  it('puts the code, the server logs and the agent together, and leads to the agent\'s settings', async () => {
    const actions = await renderSection({ uid: 'c1', pathname: '/c' });
    ['routes', 'drift', 'logs'].forEach((id) => expect(screen.getByTestId(id)).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('overview-agent'));
    expect(actions.find(({ type }) => type.endsWith('addTab')).payload).toEqual({ type: 'preferences', uid: 'c1-preferences', collectionUid: 'c1' });
    expect(actions.find(({ type }) => type.endsWith('updateActivePreferencesTab')).payload).toEqual({ tab: 'agent' });
  });

  it('shows nothing for a collection that is not in a folder', async () => {
    await renderSection({ uid: 'c1' });
    expect(screen.queryByTestId('overview-your-project')).toBeNull();
  });
});
