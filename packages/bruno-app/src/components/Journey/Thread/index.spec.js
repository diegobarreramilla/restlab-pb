import '@testing-library/jest-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { HotkeysContext } from 'providers/Hotkeys';
import Thread from './index';

const mockSend = jest.fn();
const mockOpen = jest.fn();
let mockSendingUid = null;
jest.mock('providers/Hotkeys', () => ({ HotkeysContext: require('react').createContext({}) }));
jest.mock('hooks/useSendSteps', () => () => ({ send: mockSend, sendingUid: mockSendingUid }));
jest.mock('hooks/useOpenRequest', () => () => mockOpen);

const request = (uid, name, url, gives = [], extra = {}) => ({
  uid,
  name,
  type: 'http-request',
  request: { url, method: 'GET', headers: [], params: [], body: { mode: 'none' }, auth: { mode: 'none' }, vars: { req: [], res: gives.map((one) => ({ name: one, value: 'x', enabled: true })) } },
  ...extra
});

const collection = (items, extra = {}) => ({
  uid: 'shop',
  root: {},
  environments: [{ uid: 'local', name: 'Local', variables: [{ name: 'host', value: 'http://localhost', enabled: true }] }],
  activeEnvironmentUid: 'local',
  items,
  ...extra
});

const runCommand = jest.fn();
const show = (shop, uid) => render(
  <ThemeProvider theme={{}}>
    <HotkeysContext.Provider value={{ runCommand }}>
      <Thread collection={shop} item={shop.items.find((item) => item.uid === uid)} />
    </HotkeysContext.Provider>
  </ThemeProvider>
);

const orders = [
  request('login', 'Log in', '{{host}}/login', ['token'], { response: { status: 200 } }),
  request('create', 'Create order', '{{host}}/orders?t={{token}}', ['orderId']),
  request('get', 'Get order', '{{host}}/orders/{{orderId}}')
];

beforeEach(() => {
  jest.clearAllMocks();
  mockSendingUid = null;
});

describe('Thread', () => {
  test('shows the steps in order, from the environment to the open request', () => {
    show(collection(orders), 'get');
    expect(screen.getByTestId('thread-source')).toHaveTextContent('Local');
    const stations = screen.getAllByTestId('thread-station');
    expect(stations.map((one) => one.querySelector('.station-name').textContent)).toEqual(['Log in', 'Create order', 'Get order']);
    expect(stations[0]).toHaveTextContent('200');
    expect(stations[2]).toHaveAttribute('aria-current', 'step');
  });

  test('sends the steps it needs, and every step again once the values are there', () => {
    const { unmount } = show(collection(orders), 'get');
    fireEvent.click(screen.getByTestId('thread-send'));
    expect(mockSend).toHaveBeenLastCalledWith(['login', 'create', 'get']);
    unmount();

    show(collection(orders, { runtimeVariables: { token: 't', orderId: 1 } }), 'get');
    expect(screen.getByTestId('thread-send')).toHaveTextContent('Send the 3 steps again');
    fireEvent.click(screen.getByTestId('thread-send'));
    expect(mockSend).toHaveBeenLastCalledWith(['login', 'create', 'get']);
  });

  test('does not let the steps be sent twice at once', () => {
    mockSendingUid = 'login';
    show(collection(orders), 'get');
    expect(screen.getByTestId('thread-send')).toBeDisabled();
  });

  test('names who goes on with the response, and opens it', () => {
    show(collection(orders), 'create');
    fireEvent.click(screen.getByTestId('thread-follower'));
    expect(mockOpen).toHaveBeenCalledWith(expect.objectContaining({ uid: 'get' }));
  });

  test('says how many values are missing, and where each one comes from', () => {
    show(collection([request('a', 'Apply', '{{host}}/{{coupon}}')]), 'a');
    expect(screen.queryByTestId('thread-send')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('thread-values'));
    const table = screen.getByTestId('thread-values-table');
    expect(screen.getByTestId('thread-values')).toHaveTextContent('1 value missing');
    expect(table).toHaveTextContent('The environment Local');
    expect(table).toHaveTextContent('Nowhere');
  });

  test('never shows the value of a secret', () => {
    const shop = collection([request('a', 'A', '{{key}}')], {
      environments: [{ uid: 'local', name: 'Local', variables: [{ name: 'key', value: 'top-secret', enabled: true, secret: true }] }]
    });
    show(shop, 'a');
    fireEvent.click(screen.getByTestId('thread-values'));
    expect(screen.getByTestId('thread-values-table')).not.toHaveTextContent('top-secret');
  });

  test('keeps the middle of a long journey behind a button', () => {
    const long = Array.from({ length: 7 }, (_, i) => request(`r${i}`, `Step ${i}`, i ? `{{v${i - 1}}}` : '{{host}}', [`v${i}`]));
    show(collection(long), 'r6');
    expect(screen.getAllByTestId('thread-station')).toHaveLength(3);
    fireEvent.click(screen.getByTestId('thread-show-all'));
    expect(screen.getAllByTestId('thread-station')).toHaveLength(7);
  });

  test('takes no room when the request has no values', () => {
    show(collection([request('a', 'Ping', 'https://example.com')]), 'a');
    expect(screen.queryByTestId('thread')).not.toBeInTheDocument();
  });
});
