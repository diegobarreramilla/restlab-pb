import { shortFileName, summaryOf } from './index';

describe('shortFileName', () => {
  it('keeps the folder of a file whose name says nothing', () => {
    expect(['src/orders.js', 'src/orders/index.js', 'server.js'].map(shortFileName)).toEqual(['orders.js', 'orders/index.js', 'server.js']);
  });
});

describe('summaryOf', () => {
  const end = { file: 'a.js', line: 3, why: 'sent' };

  it('says whether the line failed, turned it down or answered', () => {
    expect(summaryOf({ status: 500, end: { ...end, why: 'threw' } }).text).toBe('FAILED_AT');
    expect(summaryOf({ status: 502, end }).text).toBe('ERROR_FROM');
    expect(summaryOf({ status: 404, end })).toEqual({ text: 'REJECTED_AT', place: end });
    expect(summaryOf({ status: 200, end }).text).toBe('ANSWERED_FROM');
  });

  it('does not blame the code that only let it go on', () => {
    const textFor = (status, why) => summaryOf({ status, end: { ...end, why } }).text;
    expect([404, 400, 200].map((status) => textFor(status, 'passed'))).toEqual(['NO_ROUTE', 'NOT_YOURS', 'ANSWERED_AFTER']);
    expect([403, 200].map((status) => textFor(status, 'last'))).toEqual(['REJECTED_AFTER', 'ANSWERED_AFTER']);
  });

  it('points at the status when the code was not seen, and at nothing when all went well', () => {
    expect(summaryOf({ status: 404, end: null })).toEqual({ text: 'STATUS_ONLY', status: 404 });
    expect(summaryOf({ status: 404, end: null, isSeen: true })).toEqual({ text: 'STATUS_NOT_YOURS', status: 404 });
    expect(summaryOf({ status: 200, end: null })).toBe(null);
  });
});
