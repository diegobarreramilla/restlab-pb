import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { lazyScreen } from './index';

const Hello = ({ name }) => <p>Hello {name}</p>;

class Boundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    return this.state.error ? <p>Failed: {this.state.error.message}</p> : this.props.children;
  }
}

describe('lazyScreen', () => {
  it('renders the screen once its code has loaded', async () => {
    const Screen = lazyScreen(() => Promise.resolve({ default: Hello }));
    render(<Screen name="Ada" />);
    expect(await screen.findByText('Hello Ada')).toBeInTheDocument();
  });

  it('renders a preloaded screen on the first render', async () => {
    const load = jest.fn(() => Promise.resolve({ default: Hello }));
    const Screen = lazyScreen(load);
    await act(() => Screen.preload());
    render(<Screen name="Ada" />);
    expect(screen.getByText('Hello Ada')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('hands a failed load to the nearest error boundary', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const Screen = lazyScreen(() => Promise.reject(new Error('chunk missing')));
    render(
      <Boundary>
        <Screen />
      </Boundary>
    );
    expect(await screen.findByText('Failed: chunk missing')).toBeInTheDocument();
    console.error.mockRestore();
  });
});
