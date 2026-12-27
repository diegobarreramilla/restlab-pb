import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from 'providers/Theme';
import ReviewModal from './index';

const item = (uid) => ({ uid, name: uid, request: { method: 'GET' } });
const connection = (id, changes) => ({
  id, giver: item(`${id} giver`), receiver: item(`${id} receiver`), expression: 'res.body.id', name: `${id}Id`, isDoubtful: false,
  places: [{ id: 'url:2', where: 'url', field: '', text: 'ord-8841', isSecret: false }], ...changes
});

const open = (connections) => {
  const onConnect = jest.fn();
  render(<ThemeProvider><ReviewModal connections={connections} onConnect={onConnect} onClose={() => {}} /></ThemeProvider>);
  return onConnect;
};

describe('ReviewModal', () => {
  beforeAll(() => {
    window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  });

  it('starts with the certain ones chosen, and gives only what is chosen', () => {
    const certain = connection('order');
    const onConnect = open([connection('user', { isDoubtful: true }), certain]);
    const [first, second] = screen.getAllByTestId('journey-connection-choice');
    expect(first).toBeChecked();
    expect(second).not.toBeChecked();
    fireEvent.click(screen.getByText('Connect 1'));
    expect(onConnect).toHaveBeenCalledWith([certain]);
  });

  it('never shows a secret value', () => {
    open([connection('login', { places: [{ id: 'auth', where: 'auth', field: '', text: 'abc123def', isSecret: true }] })]);
    expect(screen.queryByText(/abc123def/)).not.toBeInTheDocument();
    expect(screen.getByText('••••••')).toBeInTheDocument();
  });
});
