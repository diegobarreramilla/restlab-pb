import { renderHook, waitFor, act } from '@testing-library/react';
import useRouteCommits from './index';

describe('useRouteCommits', () => {
  let invoke;
  let changed;
  const commit = (hash) => ({ 'src/users.js': { hash, message: 'm', author: 'a', date: '2026-12-17' } });

  beforeEach(() => {
    invoke = jest.fn(async () => commit('abc1234'));
    window.ipcRenderer = {
      invoke,
      on: jest.fn((channel, handler) => {
        if (channel === 'main:project-routes-changed') changed = handler;
        return () => {};
      })
    };
  });

  it('asks nothing without files, once per question, again on each opening and when the project changes', async () => {
    const { result, rerender } = renderHook(({ files, round }) => useRouteCommits('/collections/shop', files, round), { initialProps: { files: [], round: 0 } });
    expect(result.current).toEqual({});
    expect(invoke).not.toHaveBeenCalled();

    rerender({ files: ['src/users.js'], round: 1 });
    await waitFor(() => expect(result.current['src/users.js'].hash).toBe('abc1234'));
    rerender({ files: ['src/users.js'], round: 1 });
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith('renderer:project-routes:last-commits', { collectionPath: '/collections/shop', files: ['src/users.js'] });

    invoke.mockResolvedValue(commit('def5678'));
    rerender({ files: ['src/users.js'], round: 2 });
    // The commits shown stay until the new answer arrives.
    expect(result.current['src/users.js'].hash).toBe('abc1234');
    await waitFor(() => expect(result.current['src/users.js'].hash).toBe('def5678'));

    act(() => changed({ collectionPath: '/collections/other' }));
    expect(invoke).toHaveBeenCalledTimes(2);
    act(() => changed({ collectionPath: '/collections/shop' }));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(3));
  });

  it('drops an answer to an older question', async () => {
    let answerFirst;
    invoke.mockImplementationOnce(() => new Promise((resolve) => (answerFirst = resolve)));
    invoke.mockResolvedValueOnce(commit('new0000'));
    const { result, rerender } = renderHook(({ round }) => useRouteCommits('/collections/late', ['src/users.js'], round), { initialProps: { round: 1 } });
    rerender({ round: 2 });
    await waitFor(() => expect(result.current['src/users.js'].hash).toBe('new0000'));
    await act(async () => answerFirst(commit('old0000')));
    expect(result.current['src/users.js'].hash).toBe('new0000');
  });

  it('gives nothing when the main process cannot answer', async () => {
    invoke.mockRejectedValueOnce(new Error('no'));
    const { result } = renderHook(() => useRouteCommits('/collections/broken', ['src/users.js'], 1));
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(result.current).toEqual({});
  });
});
