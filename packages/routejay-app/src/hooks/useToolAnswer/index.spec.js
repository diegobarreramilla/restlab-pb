import '@testing-library/jest-dom';
import { act, renderHook, waitFor } from '@testing-library/react';
import useToolAnswer from './index';

describe('useToolAnswer', () => {
  it('asks nothing without a question', () => {
    const ask = jest.fn();
    const { result } = renderHook(() => useToolAnswer(ask, null));
    expect(result.current).toEqual({ isLoading: false });
    expect(ask).not.toHaveBeenCalled();
  });

  it('gives the answer, or an error when the command could not be asked', async () => {
    const { result, rerender } = renderHook(({ ask, question }) => useToolAnswer(ask, question), {
      initialProps: { ask: async () => ({ names: ['api'] }), question: 'a' }
    });
    expect(result.current).toEqual({ isLoading: true });
    await waitFor(() => expect(result.current).toEqual({ isLoading: false, names: ['api'] }));

    rerender({ ask: () => Promise.reject(new Error('no')), question: 'b' });
    await waitFor(() => expect(result.current).toEqual({ isLoading: false, error: 'collect-failed' }));
  });

  it('drops the answer to an earlier question', async () => {
    const answers = {};
    const ask = (question) => new Promise((resolve) => {
      answers[question] = () => resolve({ name: question });
    });
    const { result, rerender } = renderHook(({ question }) => useToolAnswer(ask, question), { initialProps: { question: 'old' } });
    rerender({ question: 'new' });
    await act(async () => answers.new());
    await act(async () => answers.old());
    expect(result.current).toEqual({ isLoading: false, name: 'new' });
  });
});
