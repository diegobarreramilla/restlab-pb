import { parseRunData, planIterations, RunDataError } from './run-data';

const codeOf = (text: string, format: 'csv' | 'json' = 'csv') => {
  try {
    parseRunData(text, format);
    return null;
  } catch (error) {
    return [(error as RunDataError).code, (error as RunDataError).values];
  }
};

describe('parseRunData', () => {
  it('reads a CSV with a byte mark, Windows line ends, blank lines and no final one', () => {
    expect(parseRunData('\uFEFFuser, plan\r\nana,free\r\n\r\nluis,pro', 'csv')).toEqual({ columns: ['user', 'plan'], rows: [{ user: 'ana', plan: 'free' }, { user: 'luis', plan: 'pro' }] });
  });

  it('reads commas, quotes and line breaks inside quotes, and keeps spaces and zeros', () => {
    expect(parseRunData('a,b,c\n"x, ""y""\nz", 007 ,"1;2"\n', 'csv').rows).toEqual([{ a: 'x, "y"\nz', b: ' 007 ', c: '1;2' }]);
  });

  it.each([['a;b\n1,5;2', { a: '1,5', b: '2' }], ['a\tb\n1\t2', { a: '1', b: '2' }], ['a\n1', { a: '1' }], ['"a,b";c\n1;2', { 'a,b': '1', 'c': '2' }]])('finds the separator of %j', (text, row) => {
    expect(parseRunData(text, 'csv').rows).toEqual([row]);
  });

  it('fills a short row with empty values', () => {
    expect(parseRunData('a,b\n1', 'csv').rows).toEqual([{ a: '1', b: '' }]);
    expect(parseRunData('a,b\n1,2,,', 'csv').rows).toEqual([{ a: '1', b: '2' }]);
  });

  it('reads a JSON list and keeps its types', () => {
    expect(parseRunData('[{"id":1,"on":true},{"id":2,"tags":["x"]}]', 'json')).toEqual({ columns: ['id', 'on', 'tags'], rows: [{ id: 1, on: true }, { id: 2, tags: ['x'] }] });
  });

  it('says what is wrong with a file and where', () => {
    expect(codeOf('')).toEqual(['EMPTY', {}]);
    expect(codeOf('a,b\n')).toEqual(['EMPTY', {}]);
    expect(codeOf('a,,b\n1,2,3')).toEqual(['EMPTY_COLUMN', { column: 2 }]);
    expect(codeOf('a,a\n1,2')).toEqual(['REPEATED_COLUMN', { name: 'a' }]);
    expect(codeOf('a,b\n1,2\n1,2,3')).toEqual(['EXTRA_VALUES', { line: 3, values: 3, columns: 2 }]);
    expect(codeOf('a,b\n1,"2\n3,4')).toEqual(['UNCLOSED_QUOTE', { line: 2 }]);
    expect(codeOf('{"a":1}', 'json')).toEqual(['NOT_A_LIST', {}]);
    expect(codeOf('[1]', 'json')).toEqual(['NOT_A_LIST', {}]);
    expect(codeOf('[]', 'json')).toEqual(['EMPTY', {}]);
    expect(codeOf('nope', 'json')?.[0]).toBe('INVALID_JSON');
  });

  it('does not let a column touch the prototype of a row', () => {
    const [row] = parseRunData('__proto__,a\nx,1', 'csv').rows;
    expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
    expect(row).toEqual({ a: '1' });
  });
});

describe('planIterations', () => {
  const rows = [{ a: 1 }, { a: 2 }, { a: 3 }];

  it('runs a row each time, or as many times as asked', () => {
    expect(planIterations({})).toEqual([{}]);
    expect(planIterations({ rows })).toEqual(rows);
    expect(planIterations({ count: 2 })).toEqual([{}, {}]);
    expect(planIterations({ rows, count: 2 })).toEqual(rows.slice(0, 2));
    expect(planIterations({ rows, count: 9 })).toEqual(rows);
    [0, -1, 1.5, NaN].forEach((count) => expect(planIterations({ count })).toEqual([{}]));
  });
});
