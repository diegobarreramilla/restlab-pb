import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import WorkArea from './index';

jest.mock('components/RequestTabPanel', () => {
  const PanelProbe = () => {
    const { usePaneTabUid: useTabUid, useIsFocusedPane: useFocused } = jest.requireActual('hooks/usePaneTab');
    return <p>{`${useTabUid()}${useFocused() ? ' (focused)' : ''}`}</p>;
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
});
