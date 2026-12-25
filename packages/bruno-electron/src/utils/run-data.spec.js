const fs = require('fs');
const os = require('os');
const path = require('path');
const { readRunDataFile } = require('./run-data');

describe('readRunDataFile', () => {
  let dir;
  const write = (name, text) => {
    fs.writeFileSync(path.join(dir, name), text);
    return path.join(dir, name);
  };
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'run-data-'));
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('reads by extension', async () => {
    expect((await readRunDataFile(write('a.csv', 'id\n1'))).rows).toEqual([{ id: '1' }]);
    expect((await readRunDataFile(write('a.JSON', '[{"id":1}]'))).rows).toEqual([{ id: 1 }]);
  });

  it('explains what is wrong instead of failing', async () => {
    expect((await readRunDataFile(path.join(dir, 'none.csv'))).error).toMatch(/no longer there/);
    expect((await readRunDataFile(write('b.csv', 'a,b\n1,2,3'))).error).toBe('Line 2 of the data file has 3 values for 2 columns');
    expect((await readRunDataFile(dir)).error).toMatch(/could not be read/);
  });
});
