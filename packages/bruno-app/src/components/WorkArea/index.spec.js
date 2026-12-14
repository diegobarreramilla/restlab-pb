import '@testing-library/jest-dom';
import React from 'react';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import WorkArea from './index';

let mockPanelsMounted = 0;
jest.mock('components/RequestTabPanel', () => {
  const { useState } = jest.requireActual('react');
  const PanelProbe = () => {
    const { usePaneTabUid: useTabUid, useIsFocusedPane: useFocused } = jest.requireActual('hooks/usePaneTab');
    const [mount] = useState(() => ++mockPanelsMounted);
    return <p data-mount={mount}>{`${useTabUid()}${useFocused() ? ' (focused)' : ''}`}</p>;
  };
  return PanelProbe;
});
jest.mock('components/AppPreviewKeepAlive', () => () => null);
jest.mock('components/RequestTabPanel/TabPanelErrorBoundary', () => ({ children }) => children);

const renderWorkArea = (split) => {
  const dispatched = [];
  const tabs = [{ uid: 'a' }, { uid: 'b' }];
  const store = configureStore({
    reducer: { tabs: (state = { tabs, activeTabUid: 'a', split }) => state },
    middleware: (getDefault) => getDefault().concat(() => (next) => (action) => {
      dispatched.push(action.type);
      return next(action);
    })
  });
  render(<Provider store={store}><WorkArea /></Provider>);
  return dispatched;
};

describe('WorkArea', () => {
  it('shows the active tab alone while not split', () => {
    renderWorkArea(null);
    expect(screen.getByText('a (focused)')).toBeInTheDocument();
    expect(screen.queryByTestId('work-area-pane-first')).not.toBeInTheDocument();
  });

  it('shows each pane with its own tab, the focused one marked', () => {
    renderWorkArea({ orientation: 'vertical', otherTabUid: 'b', otherFirst: true });
    expect(screen.getByTestId('work-area-pane-first')).toHaveTextContent('b');
    expect(screen.getByTestId('work-area-pane-second')).toHaveTextContent('a (focused)');
    expect(screen.getByTestId('work-area-pane-second')).toHaveClass('focused');
  });

  it('moves the focus to a pane when it is pressed', () => {
    const dispatched = renderWorkArea({ orientation: 'vertical', otherTabUid: 'b', otherFirst: true });
    fireEvent.mouseDown(screen.getByText('b'));
    expect(dispatched).toContain('tabs/focusOtherPane');
  });

  it('keeps the open request mounted when the area is split', () => {
    const store = configureStore({
      reducer: { tabs: (state = { tabs: [{ uid: 'a' }], activeTabUid: 'a', split: null }, action) => (action.type === 'split' ? { ...state, split: action.split } : state) }
    });
    render(<Provider store={store}><WorkArea /></Provider>);
    const mountedBefore = screen.getByText('a (focused)').dataset.mount;

    act(() => {
      store.dispatch({ type: 'split', split: { orientation: 'vertical', otherTabUid: 'a', otherFirst: true } });
    });

    expect(screen.getByTestId('work-area-pane-first').querySelector('p').dataset.mount).toBe(mountedBefore);
  });
});
