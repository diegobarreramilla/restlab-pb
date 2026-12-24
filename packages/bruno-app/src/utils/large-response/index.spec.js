import { canShowWholeResponse, isLargeResponse, previewLargeResponse } from './index';

const MB = 1024 * 1024;
const toBase64 = (text) => Buffer.from(text).toString('base64');

describe('large responses', () => {
  it('are the ones over 10 MB, and can be shown whole up to 50 MB', () => {
    expect([10 * MB, 10 * MB + 1].map(isLargeResponse)).toEqual([false, true]);
    expect([50 * MB, 50 * MB + 1].map(canShowWholeResponse)).toEqual([true, false]);
  });

  it('show the start of a JSON body, formatted although it is cut', () => {
    const body = JSON.stringify(Array.from({ length: 60000 }, (_, id) => ({ id, name: `artículo ${id}` })));
    const { text, bytes } = previewLargeResponse(toBase64(body), 'json');
    expect(bytes).toBe(MB);
    expect(text.startsWith('[\n  {\n    "id": 0,\n    "name": "artículo 0"\n  },')).toBe(true);
    expect(text).not.toContain('\uFFFD');
    expect(text).not.toContain('artículo 59999');
  });

  it('show text as it is, never ending in half a character', () => {
    const { text } = previewLargeResponse(toBase64('ñ'.repeat(MB)), 'raw');
    expect(text).toMatch(/^ñ+$/);
    expect(previewLargeResponse(toBase64('<a>' + 'b'.repeat(2 * MB)), 'xml').text.startsWith('<a>bbb')).toBe(true);
  });

  it('show less of the hex view, and nothing without a body', () => {
    expect(previewLargeResponse(toBase64('a'.repeat(MB)), 'hex').bytes).toBe(MB / 4);
    expect(previewLargeResponse(null, 'json')).toEqual({ text: '', bytes: 0 });
  });
});
