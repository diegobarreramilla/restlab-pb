const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { createCodeTracer, findRun } = require('.');

const SERVER = `const http = require('http');
const { find } = require('./orders');
const allow = (req) => req.headers['x-user'] === 'me';
const readBody = (req, done) => {
  let body = '';
  req.on('data', (chunk) => { body += chunk; });
  req.on('end', () => {
    done(body);
  });
};
const handler = async (req, res) => {
  if (req.method === 'POST') {
    return readBody(req, (body) => {
      res.end('got ' + body.length);
    });
  }
  if (!allow(req)) {
    res.statusCode = 401;
    return res.end();
  }
  const order = await find(req.url.split('/').pop());
  if (!order) {
    res.statusCode = 404;
    return res.end('none');
  }
  res.end(JSON.stringify(order));
};
setInterval(function tick() {
  let count = 0;
  count++;
}, 1);
const server = http.createServer((req, res) => handler(req, res).catch((error) => {
  res.statusCode = 500;
  res.end(error.message);
}));
server.listen(0, '127.0.0.1', () => console.log('port ' + server.address().port));
`;
const ORDERS = `const rows = { 1: { id: 1 } };
exports.find = async (id) => {
  await new Promise((resolve) => setTimeout(resolve, 20));
  if (id === 'broken') {
    throw new Error('bad id');
  }
  if (id === 'many') {
    let total = 0;
    for (let i = 0; i < 300000; i++) {
      total += i;
    }
    return { total };
  }
  if (id === 'null') {
    const row = null;
    row.id = id;
    return row;
  }
  return rows[id];
};
`;

const wait = (stream, pattern) => new Promise((resolve) => {
  let text = '';
  stream.on('data', (chunk) => {
    text += chunk;
    const found = pattern.exec(text);
    if (found) resolve(Number(found[1]));
  });
});

const get = (port, url, headers = { 'x-user': 'me' }) => new Promise((resolve, reject) => {
  http.get({ host: '127.0.0.1', port, path: url, headers }, (response) => {
    response.resume();
    response.on('end', () => resolve(response.statusCode));
  }).on('error', reject);
});

describe('the code a request runs', () => {
  let dir;
  let server;
  let port;
  let inspectPort;
  const tracer = createCodeTracer();

  beforeAll(async () => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'code-trace-')));
    fs.writeFileSync(path.join(dir, 'server.js'), SERVER);
    fs.writeFileSync(path.join(dir, 'orders.js'), ORDERS);
    server = spawn(process.execPath, ['--inspect=127.0.0.1:0', 'server.js'], { cwd: dir, env: { PATH: process.env.PATH } });
    [port, inspectPort] = await Promise.all([wait(server.stdout, /port (\d+)/), wait(server.stderr, /ws:\/\/127\.0\.0\.1:(\d+)\//)]);
  });

  afterAll(() => {
    server.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const trace = async (url, headers) => {
    const { traceId, error } = await tracer.start({ projectPath: dir, port: inspectPort });
    expect(error).toBeUndefined();
    const status = await get(port, url, headers);
    return tracer.collect({ traceId, method: 'GET', url: `http://127.0.0.1:${port}${url}`, status });
  };

  it('tells the two branches of an if apart, ten sends in a row', async () => {
    for (let index = 0; index < 10; index++) {
      const isFound = index % 2 === 0;
      const { end } = await trace(isFound ? '/orders/1' : '/orders/9');
      expect(end).toEqual({ file: 'server.js', why: 'sent', ...(isFound ? { line: 26, code: 'res.end(JSON.stringify(order));' } : { line: 24, code: 'return res.end(\'none\');' }) });
    }
  });

  it('gives the functions in the order it got to them, with what was run of each', async () => {
    const { functions } = await trace('/orders/1');
    expect(functions.map(({ name, file }) => [name, file])).toEqual(expect.arrayContaining([['handler', 'server.js'], ['allow', 'server.js'], ['find', 'orders.js']]));
    expect(functions.some(({ name }) => name === 'tick')).toBe(false);
    const handler = functions.find(({ name }) => name === 'handler');
    expect(handler.lines.filter(({ state }) => state === 'skipped').map(({ number }) => number)).toEqual([13, 14, 15, 18, 19, 23, 24]);
  });

  it('follows a body that is read piece by piece, to the line that answers', async () => {
    const { traceId } = await tracer.start({ projectPath: dir, port: inspectPort });
    const url = `http://127.0.0.1:${port}/orders`;
    const { status } = await new Promise((resolve, reject) => {
      const request = http.request(url, { method: 'POST' }, (response) => {
        response.resume();
        response.on('end', () => resolve({ status: response.statusCode }));
      }).on('error', reject);
      request.write('one');
      setTimeout(() => request.end('two'), 60);
    });
    const { end, functions } = await tracer.collect({ traceId, method: 'POST', url, status });
    expect(end).toMatchObject({ why: 'sent', code: 'res.end(\'got \' + body.length);' });
    expect(functions.map(({ name }) => name)).toContain('readBody');
  });

  it('stops where the request was turned away', async () => {
    const { end, functions } = await trace('/orders/1', {});
    expect(end).toMatchObject({ file: 'server.js', line: 19 });
    expect(functions.some(({ name }) => name === 'find')).toBe(false);
  });

  it('finds the line that failed, thrown on purpose or not', async () => {
    expect((await trace('/orders/broken')).end).toEqual({ file: 'orders.js', line: 5, code: 'throw new Error(\'bad id\');', why: 'threw' });
    expect((await trace('/orders/null')).end).toEqual({ file: 'orders.js', line: 16, code: 'row.id = id;', why: 'threw' });
  });

  it('does not mix requests that are answered at the same time', async () => {
    const { traceId } = await tracer.start({ projectPath: dir, port: inspectPort });
    await Promise.all([get(port, '/orders/broken'), get(port, '/orders/9'), get(port, '/orders/1')]);
    const { end } = await tracer.collect({ traceId, method: 'GET', url: `http://127.0.0.1:${port}/orders/9`, status: 404 });
    expect(end).toMatchObject({ file: 'server.js', line: 24 });
  });

  it('does not hold up a server that goes through a long loop', async () => {
    const at = Date.now();
    const { functions } = await trace('/orders/many');
    expect(Date.now() - at).toBeLessThan(4000);
    expect(functions.find(({ name }) => name === 'find').last.line).toBe(12);
  });

  it('says why it cannot, and leaves nothing in the server', async () => {
    expect(await tracer.start({ projectPath: dir, port: port })).toEqual({ error: 'not-listening' });
    const other = fs.mkdtempSync(path.join(dir, 'other-'));
    fs.writeFileSync(path.join(other, 'server.js'), SERVER);
    expect(await tracer.start({ projectPath: other, port: inspectPort })).toEqual({ error: 'other-project' });
    const { traceId } = await tracer.start({ projectPath: dir, port: inspectPort });
    expect(await tracer.collect({ traceId, method: 'GET', url: 'http://127.0.0.1/none', status: 200 })).toEqual({ error: 'not-received' });
    expect(await tracer.collect({ traceId, method: 'GET', url: 'http://127.0.0.1/none', status: 200 })).toEqual({ error: 'closed' });
  });
});

it('leaves a server alone when its version of Node.js would not stand being watched', async () => {
  const sent = [];
  const session = { on: () => {}, close: () => sent.push('close'), send: async (method) => {
    sent.push(method);
    return { result: { value: '18.20.8' } };
  } };
  const tracer = createCodeTracer({ connect: async () => session });
  expect(await tracer.start({ projectPath: '/none', port: 1 })).toEqual({ error: 'old-node' });
  expect(sent.some((method) => method.startsWith('Debugger'))).toBe(false);
});

it('takes the request with the same address before one with the same path', () => {
  const runs = [{ method: 'GET', url: '/a?x=2' }, { method: 'GET', url: '/a?x=1' }, { method: 'POST', url: '/a?x=1' }];
  expect(findRun(runs, { method: 'get', url: 'http://localhost/a?x=1' })).toBe(runs[1]);
  expect(findRun(runs, { method: 'get', url: 'http://localhost/a' })).toBe(runs[0]);
  expect(findRun(runs, { method: 'get', url: 'not an address' })).toBe(null);
});
