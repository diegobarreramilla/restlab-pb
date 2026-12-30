const fs = require('fs');
const os = require('os');
const path = require('path');
const { describe, it, expect, beforeEach, afterEach } = require('@jest/globals');
const { parseRequest } = require('@routejay/filestore');
const routes = require('../../src/commands/routes');
const { EXIT_STATUS } = require('../../src/constants');

const request = (name, method, url, extra = '', body = 'none') =>
  `meta {\n  name: ${name}\n  type: http\n  seq: 1\n}\n\n${method} {\n  url: ${url}\n  body: ${body}\n  auth: none\n}\n${extra}`;

const jsonBody = (properties, required) => ({ requestBody: { content: { 'application/json': { schema: { type: 'object', required, properties } } } } });

const HOSTILE = 'x\n}\n\nscript:pre-request {\n  console.log(1)\n}\n\nheaders {\n  a: b';

const describeApi = (paths) => JSON.stringify({ openapi: '3.0.3', info: { title: 'shop', version: '1' }, paths });

const SHOP = {
  '/orders': {
    get: { tags: ['Orders'], summary: 'List orders' },
    post: {
      tags: ['Orders'],
      summary: 'Create order',
      parameters: [{ name: 'X-Tenant', in: 'header', required: true, schema: { type: 'string', default: 'main' } }],
      ...jsonBody({ email: { type: 'string', example: 'a@b.c' }, qty: { type: 'integer' } }, ['email'])
    }
  },
  '/orders/{id}': { delete: { tags: ['Orders'], summary: 'Delete order' } },
  '/health': { get: { summary: 'Health' } }
};

describe('routejay routes', () => {
  let root;
  let originalCwd;
  let output;
  const at = (...parts) => path.join(root, ...parts);
  const read = (file) => fs.readFileSync(at(file), 'utf8');
  const write = (file, content) => {
    fs.mkdirSync(path.dirname(at(file)), { recursive: true });
    fs.writeFileSync(at(file), content);
  };
  const files = (dir = 'api') => fs.readdirSync(at(dir), { recursive: true }).map((file) => file.split(path.sep).join('/')).sort();
  const run = async (args = {}) => {
    output = [];
    await routes.handler({ project: '../openapi.json', create: false, format: 'text', ...args });
    const { exitCode } = process;
    process.exitCode = 0;
    return exitCode;
  };
  // The first code it exits with: here `exit` throws, and the command answers that too.
  const exitCodeOf = async (args) => {
    process.exit.mockClear();
    await expect(run(args)).rejects.toThrow('exit:');
    return process.exit.mock.calls[0][0];
  };
  const text = () => output.join('\n');

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-routes-')));
    write('api/bruno.json', JSON.stringify({ version: '1', name: 'shop', type: 'collection' }));
    write('api/health.bru', request('health', 'get', '{{host}}/health'));
    write('openapi.json', describeApi(SHOP));
    originalCwd = process.cwd();
    process.chdir(at('api'));
    output = [];
    jest.spyOn(console, 'log').mockImplementation((line) => output.push(line));
    jest.spyOn(console, 'error').mockImplementation((line) => output.push(line));
    jest.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`exit:${code}`);
    });
  });

  afterEach(() => {
    process.chdir(originalCwd);
    process.exitCode = 0;
    jest.restoreAllMocks();
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
  });

  it('lists what is missing and writes nothing', async () => {
    write('api/create.bru', request('create', 'post', '{{host}}/orders', '\nbody:json {\n  {"qty": 1}\n}\n', 'json'));
    const before = files();
    await run();
    expect(text()).toContain('Routes without a request: 2');
    expect(text()).toContain('GET {{host}}/orders');
    expect(text()).toContain('required header "X-Tenant" is missing');
    expect(files()).toEqual(before);

    await run({ format: 'json' });
    const answer = JSON.parse(text());
    expect(answer.missing.map(({ method, path: route }) => `${method} ${route}`).sort()).toEqual(['DELETE /orders/:id', 'GET /orders']);
    expect(answer.incomplete).toMatchObject([{ file: 'create.bru' }]);
  });

  it('creates the missing requests in their folder, and nothing the second time', async () => {
    expect(await run({ create: true })).toBe(0);
    expect(files()).toEqual(['Orders', 'Orders/Create order.bru', 'Orders/Delete order.bru', 'Orders/List orders.bru', 'Orders/folder.bru', 'bruno.json', 'health.bru']);
    const created = parseRequest(read('api/Orders/Create order.bru'), { format: 'bru' });
    expect(created.request).toMatchObject({ method: 'POST', url: '{{host}}/orders', auth: { mode: 'inherit' } });
    expect(JSON.parse(created.request.body.json).email).toBe('a@b.c');

    const before = files();
    await run({ create: true });
    expect(text()).toContain('No request was created');
    expect(files()).toEqual(before);
  });

  it('writes a collection in YAML too, for the server it is given', async () => {
    // Windows does not remove the folder a process is in
    process.chdir(root);
    fs.rmSync(at('api'), { recursive: true });
    write('api/opencollection.yml', 'opencollection: 1.0.0\ninfo:\n  name: shop\n');
    process.chdir(at('api'));
    await run({ create: true, server: 'https://api.test' });
    expect(parseRequest(read('api/Orders/List orders.yml'), { format: 'yml' }).request.url).toBe('https://api.test/orders');
  });

  it('never writes over a file', async () => {
    write('api/Orders/List orders.bru', request('mine', 'get', '{{host}}/mine'));
    const mine = read('api/Orders/List orders.bru');
    await run({ create: true });
    expect(read('api/Orders/List orders.bru')).toBe(mine);
    expect(files()).toContain('Orders/List orders 1.bru');
  });

  (process.platform === 'win32' ? it.skip : it)('does not follow a link out of the collection', async () => {
    fs.mkdirSync(at('outside'));
    fs.symlinkSync(at('outside'), at('api/Orders'));
    await run({ create: true });
    expect(files('outside')).toEqual([]);
    expect(files()).toContain('Orders 1/List orders.bru');

    write('elsewhere.bru', request('linked', 'post', '{{host}}/orders'));
    const linked = read('elsewhere.bru');
    fs.symlinkSync(at('elsewhere.bru'), at('api/linked.bru'));
    expect(await exitCodeOf({ complete: 'linked.bru' })).toBe(EXIT_STATUS.ERROR_GENERIC);
    expect(read('elsewhere.bru')).toBe(linked);
  });

  it('keeps what a description says from becoming a script, a path or a file the collection reads', async () => {
    write('openapi.json', describeApi({
      '/a': { get: { summary: HOSTILE, tags: [HOSTILE] }, post: { summary: '../../escape', tags: ['../..'] }, put: { summary: 'folder' } },
      '/b': { get: { summary: 'one', tags: ['environments'] }, post: { summary: 'two', tags: ['environments'] } },
      '/c': { get: { parameters: [{ name: HOSTILE, in: 'header', required: true, example: HOSTILE, schema: { type: 'string' } }] } }
    }));
    await run({ create: true });
    const created = files().filter((file) => file.endsWith('.bru'));
    created.forEach((file) => expect(read(`api/${file}`)).not.toMatch(/^script:/m));
    expect(created).toEqual(expect.arrayContaining(['environments 1/one.bru', 'folder 1.bru']));
    expect(fs.readdirSync(root).sort()).toEqual(['api', 'openapi.json']);
  });

  it('adds to one request what its route requires and keeps the rest', async () => {
    const script = '\nheaders {\n  X-Mine: 1\n}\n\nbody:json {\n  {\n    "qty": {{qty}}\n  }\n}\n\nscript:pre-request {\n  bru.setVar("a", 1);\n}\n';
    write('api/create.bru', request('create', 'post', '{{host}}/orders', script, 'json'));
    write('api/other.bru', request('other', 'post', '{{host}}/orders'));
    const other = read('api/other.bru');
    await run({ complete: 'create.bru' });

    const { request: completed } = parseRequest(read('api/create.bru'), { format: 'bru' });
    expect(completed.headers.map(({ name, value }) => [name, value])).toEqual([['X-Mine', '1'], ['X-Tenant', 'main']]);
    expect(completed.body.json).toContain('"qty": {{qty}}');
    expect(completed.body.json).toContain('"email": "a@b.c"');
    expect(completed.script.req).toContain('bru.setVar("a", 1);');
    expect(read('api/other.bru')).toBe(other);

    await run({ complete: 'create.bru' });
    expect(text()).toContain('Nothing to add');
  });

  it('completes only a request of this collection', async () => {
    write('elsewhere.bru', request('elsewhere', 'post', '{{host}}/orders'));
    expect(await exitCodeOf({ complete: '../elsewhere.bru' })).toBe(EXIT_STATUS.ERROR_FILE_NOT_FOUND);
    expect(await exitCodeOf({ complete: 'health.bru', create: true })).toBe(EXIT_STATUS.ERROR_GENERIC);
  });

  it('does not create the routes whose start is unknown', async () => {
    fs.rmSync(at('api/health.bru'));
    write('project/src/users.js', 'const router = require(\'express\').Router();\nrouter.get(\'/users\', list);\nmodule.exports = router;\n');
    write('project/package.json', JSON.stringify({ dependencies: { express: '4' } }));
    await run({ project: '../project', create: true });
    expect(text()).toContain('No request was created');
    expect(text()).toContain('GET /users');
    expect(files()).toEqual(['bruno.json']);
  });

  it('says why it cannot read the project', async () => {
    expect(await exitCodeOf({ project: '../nope' })).toBe(EXIT_STATUS.ERROR_FILE_NOT_FOUND);
  });
});
