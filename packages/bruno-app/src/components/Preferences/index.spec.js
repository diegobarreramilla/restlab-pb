import React from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'providers/Theme';
import appReducer from 'providers/ReduxStore/slices/app';
import Preferences from './index';

jest.mock('./General', () => () => <div>general panel</div>);
jest.mock('./Themes', () => () => <div>themes panel</div>);
jest.mock('./Display', () => () => <div>display panel</div>);
jest.mock('./ProxySettings', () => () => null);
jest.mock('./ClientCertSettings', () => () => null);
jest.mock('./Keybindings', () => () => null);
jest.mock('./AI', () => () => null);
jest.mock('./Cache/index', () => () => null);
jest.mock('./Support', () => () => null);
const mockVisibleBetaFeatures = jest.fn(() => []);
jest.mock('./Beta', () => ({
  __esModule: true,
  default: () => <div>beta panel</div>,
  visibleBetaFeatures: () => mockVisibleBetaFeatures()
}));

const renderPreferences = () => {
  const store = configureStore({ reducer: { app: appReducer } });
  render(
    <Provider store={store}>
      <ThemeProvider>
        <Preferences />
      </ThemeProvider>
    </Provider>
  );
};

describe('Preferences tabs', () => {
  it('marks the open section and names its panel', () => {
    renderPreferences();
    const general = screen.getByRole('tab', { name: 'General' });
    expect(general).toHaveAttribute('aria-selected', 'true');
    expect(general).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Themes' })).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('General');
  });

  it('moves between sections with the arrow keys', () => {
    renderPreferences();
    const general = screen.getByRole('tab', { name: 'General' });
    general.focus();

    fireEvent.keyDown(general, { key: 'ArrowDown' });
    expect(screen.getByRole('tab', { name: 'Themes' })).toHaveFocus();
    expect(screen.getByText('themes panel')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Themes' }), { key: 'ArrowUp' });
    fireEvent.keyDown(general, { key: 'ArrowUp' });
    expect(screen.getByRole('tab', { name: 'Support' })).toHaveFocus();
  });

  describe('the Beta section', () => {
    afterEach(() => {
      mockVisibleBetaFeatures.mockReturnValue([]);
    });

    it('is left out while it has nothing to offer', () => {
      renderPreferences();

      expect(screen.queryByRole('tab', { name: 'Beta' })).not.toBeInTheDocument();
    });

    it('appears when a beta feature can be turned on', () => {
      mockVisibleBetaFeatures.mockReturnValue([{ id: 'mock-server' }]);
      renderPreferences();

      expect(screen.getByRole('tab', { name: 'Beta' })).toBeInTheDocument();
    });
  });
});
