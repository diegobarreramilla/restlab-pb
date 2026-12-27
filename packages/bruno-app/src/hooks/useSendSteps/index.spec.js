import { renderHook, act } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import toast from 'react-hot-toast';
import useSendSteps from './index';

jest.mock('react-hot-toast', () => ({ __esModule: true, default: { error: jest.fn() } }));
let mockAnswers;
const mockSent = [];
jest.mock('providers/ReduxStore/slices/collections/actions', () => ({
  sendRequest: (item) => async (dispatch) => {
    mockSent.push(item.uid);
    const { response, gives, later } = mockAnswers[item.uid];
    dispatch({ type: 'answer', uid: item.uid, response });
    if (gives) later ? setTimeout(() => dispatch({ type: 'values', gives }), later) : dispatch({ type: 'values', gives });
  }
}));

const request = (uid, url, gives = []) => ({
  uid,
  name: uid,
  type: 'http-request',
  request: { url, headers: [], params: [], body: { mode: 'none' }, auth: { mode: 'none' }, vars: { req: [], res: gives.map((name) => ({ name, value: 'x', enabled: true })) } }
});

const initial = { collections: [{ uid: 'c', root: {}, environments: [], runtimeVariables: {}, items: [request('login', '/login', ['token']), request('get', '/{{token}}', ['id']), request('end', '/{{id}}')] }] };
const collections = (state = initial, action) => {
  const [collection] = state.collections;
  if (action.type === 'answer') {
    return { collections: [{ ...collection, items: collection.items.map((item) => (item.uid === action.uid ? { ...item, response: action.response } : item)) }] };
  }
  if (action.type === 'values') return { collections: [{ ...collection, runtimeVariables: { ...collection.runtimeVariables, ...action.gives } }] };
  return state;
};

const run = async (uids) => {
  const store = configureStore({ reducer: { collections } });
  const { result } = renderHook(() => useSendSteps('c'), { wrapper: ({ children }) => <Provider store={store}>{children}</Provider> });
  await act(() => result.current.send(uids));
  return result;
};

beforeEach(() => {
  mockSent.length = 0;
  jest.clearAllMocks();
});

test('sends each step once the values of the one before are there', async () => {
  mockAnswers = { login: { response: { status: 200 }, gives: { token: 't' }, later: 30 }, get: { response: { status: 200 }, gives: { id: 1 } }, end: { response: { status: 200 } } };
  const result = await run(['login', 'get', 'end']);
  expect(mockSent).toEqual(['login', 'get', 'end']);
  expect(result.current.sendingUid).toBeNull();
  expect(toast.error).not.toHaveBeenCalled();
});

test('stops at the first step that fails and says which', async () => {
  mockAnswers = { login: { response: { status: 401 } } };
  await run(['login', 'get', 'end']);
  expect(mockSent).toEqual(['login']);
  expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('login'));
});

test('does not send the next step without its value', async () => {
  jest.useFakeTimers({ advanceTimers: 200 });
  mockAnswers = { login: { response: { status: 200 } } };
  await run(['login', 'get', 'end']);
  jest.useRealTimers();
  expect(mockSent).toEqual(['login']);
  expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('token'));
}, 15000);

test('stops quietly when the person closes the dialog that asked for a value', async () => {
  mockAnswers = { login: { response: undefined } };
  await run(['login', 'get']);
  expect(mockSent).toEqual(['login']);
  expect(toast.error).not.toHaveBeenCalled();
});
