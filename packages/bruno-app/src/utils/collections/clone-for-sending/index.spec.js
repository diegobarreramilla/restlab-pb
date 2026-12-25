import { cloneForSending } from './index';

const response = { status: 200, data: [1], dataBuffer: 'WzFd' };

describe('cloneForSending', () => {
  const collection = {
    uid: 'c1',
    timeline: [{ data: { response } }],
    runnerResult: { items: [{ responseReceived: response }] },
    runtimeVariables: { token: 'a' },
    items: [
      { uid: 'f1', type: 'folder', items: [{ uid: 'r1', request: { url: '/a' }, response, requestSent: { url: '/a' } }] },
      { uid: 'r2', request: { url: '/b' }, draft: { request: { url: '/c' } }, response, examples: [{ response: { status: 201 } }] }
    ]
  };

  it('leaves out the results of earlier requests at every level', () => {
    expect(cloneForSending(collection)).toEqual({
      uid: 'c1',
      runtimeVariables: { token: 'a' },
      items: [
        { uid: 'f1', type: 'folder', items: [{ uid: 'r1', request: { url: '/a' } }] },
        { uid: 'r2', request: { url: '/b' }, draft: { request: { url: '/c' } }, examples: [{ response: { status: 201 } }] }
      ]
    });
  });

  it('returns a copy that can change without touching the original', () => {
    const copy = cloneForSending(collection);
    copy.items[0].items[0].request.url = '/changed';
    copy.runtimeVariables.token = 'b';
    expect(collection.items[0].items[0].request.url).toBe('/a');
    expect(collection.runtimeVariables.token).toBe('a');
    expect(collection.items[1].response).toBe(response);
  });

  it('accepts a missing item', () => {
    expect(cloneForSending(undefined)).toBeUndefined();
  });
});
