import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import JourneyMap from './index';
import { placeCards, CARD_HEIGHT } from './layout';

const mockSend = jest.fn();
const mockOpen = jest.fn();
jest.mock('../Connections', () => () => null);
jest.mock('../PathRun', () => ({ items }) => <p data-testid="path-run">{items.map(({ uid }) => uid).join(',')}</p>);
jest.mock('hooks/useSendSteps', () => () => ({ send: mockSend, sendingUid: null }));
jest.mock('hooks/useOpenRequest', () => () => mockOpen);
jest.mock('ui/Button', () => ({ children, onClick, disabled, ...rest }) => <button onClick={onClick} disabled={disabled} data-testid={rest['data-testid']}>{children}</button>);

const request = (uid, name, url, gives = []) => ({
  uid,
  name,
  type: 'http-request',
  request: { url, method: 'GET', headers: [], params: [], body: { mode: 'none' }, auth: { mode: 'none' }, vars: { req: [], res: gives.map((one) => ({ name: one, value: 'x', enabled: true })) } }
});
const show = (items) => render(<ThemeProvider theme={{}}><JourneyMap collection={{ uid: 'c', root: {}, environments: [], items }} /></ThemeProvider>);
const orders = [request('login', 'Log in', '/login', ['token']), request('list', 'List orders', '/orders?t={{token}}'), request('ping', 'Ping', '/ping')];

beforeEach(() => jest.clearAllMocks());

describe('JourneyMap', () => {
  test('joins the requests that pass values and lists the loose ones', () => {
    show(orders);
    expect(screen.getAllByTestId('journey-card')).toHaveLength(2);
    expect(screen.getByText('1 request on its own')).toBeInTheDocument();
    fireEvent.click(screen.getByTitle('Ping'));
    expect(mockOpen).toHaveBeenCalledWith(expect.objectContaining({ uid: 'ping' }));
  });

  test('says what a request takes, and sends up to it', () => {
    show(orders);
    fireEvent.click(screen.getByTitle('List orders'));
    expect(screen.getByTestId('journey-details')).toHaveTextContent('token');
    expect(screen.getByTestId('path-run')).toHaveTextContent('login,list');
    fireEvent.click(screen.getByTestId('journey-send'));
    expect(mockSend).toHaveBeenCalledWith(['login', 'list']);
    fireEvent.click(screen.getByTestId('journey-open'));
    expect(mockOpen).toHaveBeenCalledWith(expect.objectContaining({ uid: 'list' }));
  });

  test('explains how to join requests when none are', () => {
    show([request('ping', 'Ping', '/ping')]);
    expect(screen.getByText('No request uses the response of another yet')).toBeInTheDocument();
  });

  test('finds a request by its name', () => {
    show(orders);
    fireEvent.change(screen.getByTestId('journey-find'), { target: { value: 'nothing like it' } });
    expect(screen.getByText('No request matches your search')).toBeInTheDocument();
  });
});

test('no two cards of a column lie over each other', () => {
  const column = (n, prefix) => Array.from({ length: n }, (_, i) => ({ uid: `${prefix}${i}` }));
  const { cards } = placeCards({ columns: [column(3, 'a'), column(9, 'b')], links: column(9, 'b').map(({ uid }) => ({ from: 'a2', to: uid })) });
  const tops = [...cards.values()].filter(({ node }) => node.uid.startsWith('b')).map(({ y }) => y).sort((a, b) => a - b);
  tops.slice(1).forEach((y, i) => expect(y - tops[i]).toBeGreaterThan(CARD_HEIGHT));
});
