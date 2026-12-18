import { headerValue } from './index';

describe('headerValue', () => {
  it('finds a header by name in any case, in every shape the app stores headers in', () => {
    expect(headerValue({ 'Content-Type': 'text/plain' }, 'content-type')).toBe('text/plain');
    expect(headerValue([{ name: 'Allow', value: 'GET' }], 'allow')).toBe('GET');
    expect(headerValue([['Retry-After', '5']], 'retry-after')).toBe('5');
    expect(headerValue({ 'set-cookie': ['a=1', 'b=2'] }, 'set-cookie')).toBe('a=1, b=2');
  });

  it('answers null for a header that is missing, empty or not given', () => {
    expect(headerValue({ allow: '  ' }, 'allow')).toBeNull();
    expect(headerValue({}, 'allow')).toBeNull();
    expect(headerValue(null, 'allow')).toBeNull();
    expect(headerValue({ allow: null }, 'allow')).toBeNull();
  });
});
