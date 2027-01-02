import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { useDispatch, useSelector } from 'react-redux';
import themes from 'themes/index';
import Info from './index';

jest.mock('react-redux', () => ({ useDispatch: jest.fn(), useSelector: jest.fn() }));
jest.mock('components/ShareCollection/index', () => () => <div data-testid="share-collection" />);
jest.mock('components/Sidebar/Collections/Collection/ChangeCollectionVersion', () => () => null);
jest.mock('components/Sidebar/Collections/Collection/GenerateDocumentation', () => () => null);

describe('Info', () => {
  it('shares the collection from a button, so the keyboard reaches it', () => {
    useDispatch.mockReturnValue(jest.fn());
    useSelector.mockImplementation((selector) => selector({ globalEnvironments: { globalEnvironments: [] } }));
    render(
      <ThemeProvider theme={themes.light}>
        <Info collection={{ uid: 'c1', pathname: '/work/shop', items: [], environments: [] }} />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Share Collection' }));
    expect(screen.getByTestId('share-collection')).toBeInTheDocument();
  });
});
