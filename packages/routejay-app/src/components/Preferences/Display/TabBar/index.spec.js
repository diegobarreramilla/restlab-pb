import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';

jest.mock('providers/ReduxStore/slices/app', () => ({
  savePreferences: jest.fn((preferences) => ({ type: 'test/savePreferences', payload: preferences }))
}));

import { savePreferences } from 'providers/ReduxStore/slices/app';
import TabBar from './index';

const theme = {
  text: '#1f1f1f',
  font: { size: { base: '14px', sm: '12px', xs: '11px' } },
  border: { border1: '#e5e5e5', radius: { sm: '4px' } },
  colors: { text: { muted: '#8a8a8a', danger: '#d43f3f' } },
  input: { border: '#cfcfcf', focusBorder: '#8a8a8a' }
};

const renderTabBar = (layout) => {
  const store = configureStore({ reducer: { app: () => ({ preferences: { layout } }) } });
  return render(
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <TabBar />
      </ThemeProvider>
    </Provider>
  );
};

describe('Show the tab bar setting', () => {
  beforeEach(() => savePreferences.mockClear());

  it('is on when the preference was never set', () => {
    renderTabBar({ responsePaneOrientation: 'horizontal' });
    expect(screen.getByTestId('display-show-tab-bar')).toBeChecked();
  });

  it('saves the choice and keeps the rest of the layout', () => {
    renderTabBar({ responsePaneOrientation: 'vertical', showTabBar: true });
    fireEvent.click(screen.getByTestId('display-show-tab-bar'));
    expect(savePreferences).toHaveBeenCalledWith({ layout: { responsePaneOrientation: 'vertical', showTabBar: false } });
  });
});
