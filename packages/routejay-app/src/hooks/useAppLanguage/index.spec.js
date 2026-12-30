import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { useTranslation } from 'react-i18next';
import i18n, { applyLanguage } from 'src/i18n';
import useAppLanguage from './index';

const App = () => {
  useAppLanguage();
  const { t } = useTranslation();
  return <span>{t('COMMON.CANCEL')}</span>;
};

const renderWith = (preferences) => {
  const store = configureStore({ reducer: (state = { app: { preferences } }, action) => (action.type === 'load' ? { app: { preferences: action.preferences } } : state) });
  render(<Provider store={store}><App /></Provider>);
  return (next) => act(async () => { store.dispatch({ type: 'load', preferences: next }); });
};

describe('the interface language', () => {
  afterEach(async () => {
    await act(async () => applyLanguage('en'));
    window.localStorage.clear();
  });

  it('keeps the language it opened in until the preferences arrive', () => {
    applyLanguage('es');
    renderWith({});
    expect(i18n.language).toBe('es');
  });

  it('follows the preference and remembers it for the next start', async () => {
    const load = renderWith({});
    await load({ display: { language: 'es' } });
    expect(await screen.findByText('Cancelar')).toBeTruthy();
    expect(window.localStorage.getItem('routejay.language')).toBe('es');
  });
});
