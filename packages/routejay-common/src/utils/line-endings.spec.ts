import { keepLineEndings } from './line-endings';

describe('keepLineEndings', () => {
  it('gives CRLF to the content of a CRLF file', () => {
    expect(keepLineEndings('a\nb\n', 'a\r\nc\r\n')).toBe('a\r\nb\r\n');
  });

  it('does not double the carriage return of a line that already has it', () => {
    expect(keepLineEndings('a\r\nb\n', 'a\r\nc\r\n')).toBe('a\r\nb\r\n');
  });

  it('leaves the content alone when the file is LF, empty or a single line', () => {
    expect(keepLineEndings('a\nb\n', 'a\nc\n')).toBe('a\nb\n');
    expect(keepLineEndings('a\nb\n', '')).toBe('a\nb\n');
    expect(keepLineEndings('a\nb\n', 'a')).toBe('a\nb\n');
  });

  it('follows most of the lines when a file mixes both', () => {
    expect(keepLineEndings('a\nb\n', 'a\r\nb\r\nc\n')).toBe('a\r\nb\r\n');
    expect(keepLineEndings('a\nb\n', 'a\r\nb\nc\n')).toBe('a\nb\n');
  });
});
