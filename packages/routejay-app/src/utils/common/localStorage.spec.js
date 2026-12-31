import { act, renderHook } from '@testing-library/react';
import useLocalStorage from 'hooks/useLocalStorage';
import { usePersistedState } from 'hooks/usePersistedState';
import { setLocalStorageValue } from './localStorage';

const EXPENDABLE_KEYS = ['persisted::tab-1::filler', 'routejay.graphqlSchema.abc', 'routejay.grpc.reflectionCache', 'routejay.grpc.protofileCache'];

const quotaError = () => new DOMException('Quota exceeded', 'QuotaExceededError');

describe('localStorage writes', () => {
  beforeEach(() => {
    EXPENDABLE_KEYS.forEach((key) => localStorage.setItem(key, 'cached'));
    localStorage.setItem('routejay.preference', 'keep-me');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    localStorage.clear();
  });

  it('writes on the first try without clearing anything', () => {
    expect(setLocalStorageValue('routejay.theme', 'dark')).toBe(true);
    expect(localStorage.getItem('routejay.theme')).toBe('dark');
    EXPENDABLE_KEYS.forEach((key) => expect(localStorage.getItem(key)).toBe('cached'));
  });

  it('clears the view state of tabs first when the storage is full, and tries again', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw quotaError();
    });

    expect(setLocalStorageValue('routejay.theme', 'dark')).toBe(true);
    expect(localStorage.getItem('routejay.theme')).toBe('dark');
    expect(localStorage.getItem(EXPENDABLE_KEYS[0])).toBeNull();
    expect(localStorage.getItem(EXPENDABLE_KEYS[1])).toBe('cached');
    expect(localStorage.getItem('routejay.preference')).toBe('keep-me');
  });

  it('gives up without throwing, and never clears what the user chose', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw quotaError();
    });

    expect(setLocalStorageValue('routejay.theme', 'dark')).toBe(false);
    EXPENDABLE_KEYS.forEach((key) => expect(localStorage.getItem(key)).toBeNull());
    expect(localStorage.getItem('routejay.preference')).toBe('keep-me');
  });

  it('clears nothing when the write fails for another reason', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Access denied', 'SecurityError');
    });

    expect(setLocalStorageValue('routejay.theme', 'dark')).toBe(false);
    EXPENDABLE_KEYS.forEach((key) => expect(localStorage.getItem(key)).toBe('cached'));
  });

  it('keeps the component state working while the storage is full', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw quotaError();
    });

    const persisted = renderHook(() => usePersistedState({ key: 'scroll', default: 0 }));
    act(() => persisted.result.current[1](120));
    act(() => persisted.result.current[1]((previous) => previous + 1));
    expect(persisted.result.current[0]).toBe(121);

    const stored = renderHook(() => useLocalStorage('routejay.width', 200));
    act(() => stored.result.current[1](300));
    expect(stored.result.current[0]).toBe(300);
  });
});
