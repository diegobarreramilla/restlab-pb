import { responseTimings } from './index';

const at = (ms, phase) => ({ timestamp: new Date(1_000_000 + ms).toISOString(), type: 'info', message: '', phase });

describe('responseTimings', () => {
  it('splits a fresh TLS connection into its phases', () => {
    const timeline = [at(0, 'start'), at(1, 'connecting'), at(9, 'dns'), at(9, 'dns'), at(20, 'connected'), at(51, 'tls'), at(163, 'headers'), at(196, 'complete')];

    expect(responseTimings(timeline)).toEqual({
      total: 196,
      segments: [
        { key: 'dns', ms: 9 },
        { key: 'connect', ms: 11 },
        { key: 'tls', ms: 31 },
        { key: 'wait', ms: 112 },
        { key: 'download', ms: 33 }
      ]
    });
  });

  it('has only waiting and download on a reused connection', () => {
    const timeline = [at(0, 'start'), at(40, 'headers'), at(55, 'complete')];
    expect(responseTimings(timeline).segments.map(({ key }) => key)).toEqual(['wait', 'download']);
  });

  it('measures the last hop of a redirect', () => {
    const timeline = [at(0, 'start'), at(30, 'headers'), at(31, 'complete'), at(40, 'start'), at(70, 'headers'), at(90, 'complete')];
    expect(responseTimings(timeline)).toMatchObject({ total: 50, segments: [{ key: 'wait', ms: 30 }, { key: 'download', ms: 20 }] });
  });

  it('gives nothing to show for an unfinished hop or an unmarked timeline', () => {
    expect(responseTimings([at(0, 'start'), at(10, 'headers')])).toBeNull();
    expect(responseTimings([at(0, 'start'), at(10, 'complete')])).toBeNull();
    expect(responseTimings([{ timestamp: 0, message: 'x' }])).toBeNull();
    expect(responseTimings(undefined)).toBeNull();
  });
});
