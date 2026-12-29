import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import themes from 'themes/index';
import ComingFromCard from './index';

jest.mock('providers/ReduxStore/slices/app', () => ({
  savePreferences: jest.fn((preferences) => () => Promise.resolve(preferences))
}));
const { savePreferences } = jest.requireMock('providers/ReduxStore/slices/app');

const renderCard = (onboarding, onImport = jest.fn()) => {
  const store = configureStore({ reducer: { app: () => ({ preferences: { onboarding } }) } });
  render(
    <Provider store={store}>
      <ThemeProvider theme={themes.light}>
        <ComingFromCard onImport={onImport} />
      </ThemeProvider>
    </Provider>
  );
  return onImport;
};

describe('ComingFromCard', () => {
  beforeEach(() => jest.clearAllMocks());

  it('offers to import from another client', () => {
    const onImport = renderCard({});
    expect(screen.getByTestId('coming-from-card')).toHaveTextContent('Coming from Postman, Insomnia or Bruno?');
    fireEvent.click(screen.getByTestId('coming-from-import'));
    expect(onImport).toHaveBeenCalled();
  });

  it('can be set aside for good', () => {
    renderCard({ hasLaunchedBefore: true });
    fireEvent.click(screen.getByTestId('coming-from-dismiss'));
    expect(savePreferences).toHaveBeenCalledWith({ onboarding: { hasLaunchedBefore: true, importCardDismissed: true } });
  });

  it('stays away once dismissed', () => {
    renderCard({ importCardDismissed: true });
    expect(screen.queryByTestId('coming-from-card')).not.toBeInTheDocument();
  });
});
