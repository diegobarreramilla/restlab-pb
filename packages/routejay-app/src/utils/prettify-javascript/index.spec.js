import { prettifyJavaScriptString, loadJavaScriptFormatter, subscribeToJavaScriptFormatter, isJavaScriptFormatterReady } from './index';

describe('prettifyJavaScriptString', () => {
  it('returns the text as it came until prettier has loaded, then formats it and tells the views', async () => {
    const listener = jest.fn();
    subscribeToJavaScriptFormatter(listener);

    expect(prettifyJavaScriptString('const a={b:1}')).toBe('const a={b:1}');
    expect(isJavaScriptFormatterReady()).toBe(false);

    await loadJavaScriptFormatter();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(prettifyJavaScriptString('const a={b:1}')).toBe('const a = { b: 1 };\n');
  });

  it('returns code prettier cannot parse unchanged', async () => {
    await loadJavaScriptFormatter();

    expect(prettifyJavaScriptString('const = ;')).toBe('const = ;');
  });
});
