import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import themes from 'themes/index';
import { HotkeysContext } from 'providers/Hotkeys';
import UpdateNotice from './index';

const renderNotice = (updateStatus, runCommand = jest.fn()) => {
  const actions = [];
  const store = configureStore({ reducer: { app: (state = { updateStatus }, action) => {
    actions.push(action); return state;
  } } });
  render(
    <Provider store={store}>
      <HotkeysContext.Provider value={{ runCommand }}>
        <ThemeProvider theme={themes.light}>
          <UpdateNotice />
        </ThemeProvider>
      </HotkeysContext.Provider>
    </Provider>
  );
  return { actions, runCommand };
};

describe('UpdateNotice', () => {
  it('shows nothing while there is no update to act on', () => {
    renderNotice({ state: 'downloading', update: { version: '1.1.0', mandatory: false } });
    expect(screen.queryByTestId('update-notice')).not.toBeInTheDocument();
  });

  it('says an update is ready and opens Preferences › Updates', () => {
    const { actions, runCommand } = renderNotice({ state: 'ready', update: { version: '1.1.0', mandatory: false } });
    const notice = screen.getByTestId('update-notice');
    expect(notice).toHaveTextContent('Update ready');
    fireEvent.click(notice);
    expect(actions).toContainEqual(expect.objectContaining({ payload: { tab: 'updates' } }));
    expect(runCommand).toHaveBeenCalledWith('preferences.open');
  });

  it('names a security update as such', () => {
    renderNotice({ state: 'available', update: { version: '1.0.1', mandatory: true } });
    expect(screen.getByTestId('update-notice')).toHaveTextContent('Security update');
    expect(screen.getByTestId('update-notice')).toHaveAttribute('data-mandatory', 'true');
  });
});
