import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import themes from 'themes/index';
import { sendFingerprint } from 'utils/agent-server';
import ResponseCheckModal from './index';

jest.mock('nanoid', () => ({ nanoid: () => 'n'.repeat(21), customAlphabet: () => () => 'u'.repeat(21) }));
jest.mock('react-hot-toast', () => ({ error: jest.fn(), success: jest.fn() }));
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({ sendRequestSilently: jest.fn() }));

const { sendRequestSilently } = jest.requireMock('providers/ReduxStore/slices/collections/actions');

const globalEnvironments = { globalEnvironments: [], activeGlobalEnvironmentUid: null };
const collection = {
  uid: 'col-1',
  pathname: '/collections/api',
  activeEnvironmentUid: 'a',
  environments: [{ uid: 'a', name: 'Local', variables: [{ name: 'greeting', value: 'hidden-word', enabled: true, secret: true }] }],
  root: { request: { headers: [] } },
  items: []
};
const answer = (data, status = 200) => ({ status, headers: { 'content-type': 'application/json' }, data });

const renderModal = ({ method = 'GET', data, tests = '' }) => {
  const item = { uid: 'item-1', type: 'http-request', name: 'User', request: { method, url: 'http://localhost/u', headers: [], params: [], tests }, response: answer(data) };
  item.sentFingerprint = sendFingerprint(collection, item, {});
  const dispatched = [];
  const store = configureStore({
    reducer: (state = { globalEnvironments }, action) => {
      dispatched.push(action);
      return state;
    }
  });
  render(
    <Provider store={store}>
      <ThemeProvider theme={themes.light}>
        <ResponseCheckModal item={item} collection={collection} onClose={jest.fn()} />
      </ThemeProvider>
    </Provider>
  );
  return dispatched;
};

const code = () => screen.getByTestId('response-check-code').textContent;

describe('ResponseCheckModal', () => {
  beforeEach(() => sendRequestSilently.mockReset());

  it('sends a GET once more, leaves out what changed, and writes the test in the request', async () => {
    sendRequestSilently.mockReturnValue(() => Promise.resolve(answer({ name: 'Ada', visits: 2, word: 'hidden-word' })));
    const dispatched = renderModal({ data: { name: 'Ada', visits: 1, word: 'hidden-word' }, tests: 'test("mine", () => {});' });

    expect(screen.getByTestId('response-check-submit-btn')).toBeDisabled();
    await waitFor(() => expect(screen.getByTestId('response-check-status')).toHaveTextContent('was sent again'));
    expect(sendRequestSilently).toHaveBeenCalledTimes(1);
    expect(code()).toContain('name: { const: "Ada" }');
    expect(code()).toContain('visits: { type: "number" }');
    expect(code()).not.toContain('hidden-word');

    fireEvent.click(screen.getByTestId('response-check-value-name'));
    expect(code()).toContain('name: { type: "string" }');

    fireEvent.click(screen.getByTestId('response-check-submit-btn'));
    const { payload } = dispatched.find(({ type }) => type.endsWith('updateRequestTests'));
    expect(payload).toMatchObject({ itemUid: 'item-1', collectionUid: 'col-1' });
    expect(payload.tests.startsWith('test("mine", () => {});\n\n// Routejay')).toBe(true);
  });

  it('does not send a POST again', async () => {
    renderModal({ method: 'POST', data: { id: 4, name: 'Ada' } });

    expect(screen.getByTestId('response-check-status')).toHaveTextContent('A POST is not sent again');
    expect(sendRequestSilently).not.toHaveBeenCalled();
    expect(code()).toContain('id: { type: "number" }');
  });

  it('writes nothing when the two answers have another status', async () => {
    sendRequestSilently.mockReturnValue(() => Promise.resolve(answer({ error: 'busy' }, 503)));
    renderModal({ data: { name: 'Ada' } });

    await waitFor(() => expect(screen.getByTestId('response-check-status')).toHaveTextContent('answered 200 and then 503'));
    expect(screen.getByTestId('response-check-submit-btn')).toBeDisabled();
  });

  it('uses the answer on screen when the second send fails', async () => {
    sendRequestSilently.mockReturnValue(() => Promise.resolve({ error: 'connect ECONNREFUSED' }));
    renderModal({ data: { name: 'Ada' } });

    await waitFor(() => expect(screen.getByTestId('response-check-status')).toHaveTextContent('ECONNREFUSED'));
    expect(screen.getByTestId('response-check-submit-btn')).toBeEnabled();
  });
});
