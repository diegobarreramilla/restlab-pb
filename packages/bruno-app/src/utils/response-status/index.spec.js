import { statusSignal } from './index';

describe('statusSignal', () => {
  it('marks success and errors, and leaves the rest neutral', () => {
    expect([200, 204, 404, 503].map(statusSignal)).toEqual(['ok', 'ok', 'error', 'error']);
    expect([101, 301, 304, 0, undefined, 'ERR'].map(statusSignal)).toEqual([null, null, null, null, null, null]);
  });
});
