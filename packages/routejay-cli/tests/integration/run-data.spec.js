const { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } = require('@jest/globals');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const CLI_BIN = path.resolve(__dirname, '..', '..', 'bin', 'routejay.js');

const runCli = (args, cwd) =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI_BIN, 'run', ...args], { cwd });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
  });

const request = (name, seq, url, extra = '') => `meta {\n  name: ${name}\n  type: http\n  seq: ${seq}\n}\n\nget {\n  url: ${url}\n  body: none\n  auth: none\n}\n${extra}`;

describe('CLI run with data', () => {
  let server;
  let base;
  let seen;
  let dir;

  beforeAll((done) => {
    server = http.createServer((req, res) => {
      seen.push(req.url);
      res.end('{}');
    });
    server.listen(0, '127.0.0.1', () => {
      base = `http://127.0.0.1:${server.address().port}`;
      done();
    });
  });

  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    seen = [];
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bru-cli-run-data-'));
    fs.writeFileSync(path.join(dir, 'bruno.json'), JSON.stringify({ version: '1', name: 'run-data', type: 'collection' }));
    fs.writeFileSync(path.join(dir, 'first.bru'), request('first', 1, `${base}/first/{{id}}`, '\nscript:post-response {\n  bru.setVar("next", bru.getVar("id"));\n}\n'));
    fs.writeFileSync(path.join(dir, 'second.bru'), request('second', 2, `${base}/second/{{next}}`, '\nassert {\n  res.status: eq 200\n}\n'));
    fs.writeFileSync(path.join(dir, 'data.csv'), 'id\n1\n2\n3\n');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('runs every request for each row and tells the iterations apart in the three reports', async () => {
    const { code, output } = await runCli(['--csv-file-path', 'data.csv', '--reporter-json', 'r.json', '--reporter-junit', 'r.xml', '--reporter-html', 'r.html'], dir);
    expect(code).toBe(0);
    expect(seen).toEqual(['/first/1', '/second/1', '/first/2', '/second/2', '/first/3', '/second/3']);
    expect(output).toContain('Iteration 3 of 3');
    const { results, summary } = JSON.parse(fs.readFileSync(path.join(dir, 'r.json'), 'utf8'));
    expect(results.map(({ iterationIndex }) => iterationIndex)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(summary.totalRequests).toBe(6);
    expect(fs.readFileSync(path.join(dir, 'r.xml'), 'utf8')).toContain('second (iteration 3)');
    expect(fs.existsSync(path.join(dir, 'r.html'))).toBe(true);
  }, 60_000);

  it('reads JSON, and runs only the first rows with a count', async () => {
    fs.writeFileSync(path.join(dir, 'data.json'), '[{"id":7},{"id":8},{"id":9}]');
    const { code } = await runCli(['--json-file-path', 'data.json', '--iteration-count', '2'], dir);
    expect(code).toBe(0);
    expect(seen).toEqual(['/first/7', '/second/7', '/first/8', '/second/8']);
  }, 60_000);

  it('repeats a run without data, and leaves a plain run as it was', async () => {
    await runCli(['first.bru', '--iteration-count', '2'], dir);
    expect(seen).toHaveLength(2);
    await runCli(['first.bru', '--reporter-json', 'r.json'], dir);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'r.json'), 'utf8')).results[0]).not.toHaveProperty('iterationIndex');
  }, 60_000);

  it('stops at the first failure with --bail and counts what never ran in every iteration', async () => {
    fs.writeFileSync(path.join(dir, 'second.bru'), request('second', 2, `${base}/second/{{next}}`, '\nassert {\n  res.status: eq 500\n}\n'));
    const { code } = await runCli(['--csv-file-path', 'data.csv', '--bail', '--reporter-json', 'r.json'], dir);
    expect(code).toBe(1);
    expect(seen).toEqual(['/first/1', '/second/1']);
    const { results } = JSON.parse(fs.readFileSync(path.join(dir, 'r.json'), 'utf8'));
    expect(results.filter(({ skipReason }) => skipReason === 'bail').map(({ name, iterationIndex }) => [name, iterationIndex])).toEqual([['first', 1], ['second', 1], ['first', 2], ['second', 2]]);
  }, 60_000);

  it.each([
    [['--csv-file-path', 'nope.csv'], 5, 'Data file not found'],
    [['--csv-file-path', ''], 5, 'path of the data file is missing'],
    [['--csv-file-path', 'data.csv', '--json-file-path', 'x.json'], 255, 'not both'],
    [['--iteration-count', '0'], 255, 'greater than zero'],
    [['--csv-file-path', 'bad.csv'], 10, 'repeated']
  ])('sends nothing with %j', async (args, exitCode, message) => {
    fs.writeFileSync(path.join(dir, 'bad.csv'), 'a,a\n1,2\n');
    const { code, output } = await runCli(args, dir);
    expect(output).toContain(message);
    expect(code).toBe(exitCode);
    expect(seen).toEqual([]);
  }, 60_000);
});
