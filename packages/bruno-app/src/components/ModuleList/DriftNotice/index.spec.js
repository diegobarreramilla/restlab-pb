import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import useProjectRoutes from 'hooks/useProjectRoutes';
import useCodeDrift from 'hooks/useCodeDrift';
import DriftNotice from './index';

const mockDispatch = jest.fn();
jest.mock('react-redux', () => ({ useDispatch: () => mockDispatch }));
jest.mock('hooks/useProjectRoutes', () => jest.fn());
jest.mock('hooks/useCodeDrift', () => jest.fn());
jest.mock('providers/ReduxStore/slices/collections', () => ({ updateSettingsSelectedTab: (payload) => ({ type: 'settings', payload }) }));
jest.mock('providers/ReduxStore/slices/tabs', () => ({ addTab: (payload) => ({ type: 'tab', payload }) }));

const show = ({ projectPath = '/code/shop', findings = [{}, {}, {}], ...collection } = {}) => {
  useProjectRoutes.mockReturnValue({ projectPath });
  useCodeDrift.mockReturnValue({ findings });
  render(<DriftNotice collection={{ uid: 'c1', items: [], ...collection }} />);
  return screen.queryByTestId('module-drift-notice');
};

beforeEach(() => jest.clearAllMocks());

describe('DriftNotice', () => {
  it('counts the differences and opens their list', () => {
    const notice = show();
    expect(notice).toHaveTextContent('3 differences');
    fireEvent.click(notice);
    expect(mockDispatch.mock.calls.map(([action]) => action)).toEqual([
      { type: 'settings', payload: { collectionUid: 'c1', tab: 'overview' } },
      { type: 'tab', payload: { uid: 'c1', collectionUid: 'c1', type: 'collection-settings' } }
    ]);
  });

  it('compares nothing without a linked project or while the collection loads', () => {
    expect(show({ projectPath: null })).toBeNull();
    expect(show({ isLoading: true })).toBeNull();
    expect(useCodeDrift).not.toHaveBeenCalled();
  });

  it('is silent when there is no difference', () => {
    expect(show({ findings: [] })).toBeNull();
  });
});
