import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import RenewCredentials from './index';

const mockSend = jest.fn();
jest.mock('hooks/useSendSteps', () => () => ({ send: mockSend, sendingUid: null }));

const request = (uid, name, auth, gives = []) => ({
  uid,
  name,
  type: 'http-request',
  request: { url: '/', headers: [], params: [], body: { mode: 'none' }, auth, vars: { req: [], res: gives.map((variable) => ({ name: variable, value: 'x', enabled: true })) } }
});
const withToken = (login) => ({
  uid: 'c',
  root: {},
  environments: [],
  items: [login, request('get', 'Orders', { mode: 'bearer', bearer: { token: '{{token}}' } })]
});

test('names the request that gives the credentials, and sends it and then this one', () => {
  const collection = withToken(request('login', 'Log in & out', { mode: 'none' }, ['token']));
  render(<RenewCredentials item={collection.items[1]} collection={collection} />);
  expect(screen.getByTestId('renew-credentials')).toHaveTextContent('Send “Log in & out” and repeat');
  fireEvent.click(screen.getByTestId('renew-credentials'));
  expect(mockSend).toHaveBeenCalledWith(['login', 'get']);
});

test('offers nothing when no request gives them', () => {
  const collection = withToken(request('login', 'Log in', { mode: 'none' }));
  render(<RenewCredentials item={collection.items[1]} collection={collection} />);
  expect(screen.queryByTestId('renew-credentials')).not.toBeInTheDocument();
});
