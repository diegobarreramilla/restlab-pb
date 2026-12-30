const fs = require('fs');
const os = require('os');
const path = require('path');
const { describe, it, expect, beforeEach, afterEach } = require('@jest/globals');
const check = require('../../src/commands/check');
const { EXIT_STATUS } = require('../../src/constants');

const request = (name, method, url, extra = '', body = 'none') =>
  `meta {\n  name: ${name}\n  type: http\n  seq: 1\n}\n\n${method} {\n  url: ${url}\n  body: ${body}\n  auth: none\n}\n${extra}`;

const DESCRIPTION = {
  openapi: '3.0.3',
  info: { title: 'shop', version: '1' },
  paths: {
    '/orders': {
      get: {},
      post: {
        parameters: [{ name: 'X-Tenant', in: 'header', required: true, schema: { type: 'string' } }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['email'], properties: { email: { type: 'string' }, qty: { type: 'integer' } } } } } }
      }
    }
  }
};

describe('routejay check', () => {
  let root;
  let originalCwd;
  let output;
  const at = (...parts) => path.join(root, ...parts);
  const write = (file, content) => {
    fs.mkdirSync(path.dirname(at(file)), { recursive: true });
    fs.writeFileSync(at(file), content);
  };
  const run = async (args = {}) => {
    output = [];
    await check.handler({ format: 'text', ...args });
    const { exitCode } = process;
    process.exitCode = 0;
    return exitCode;
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-check-'));
    write('api/bruno.json', JSON.stringify({ version: '1', name: 'shop', type: 'collection' }));
    write('api/list.bru', request('list', 'get', '{{host}}/orders'));
    write('api/environments/Local.bru', 'vars {\n  host: http://localhost:3000\n}\n');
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

  it('exits with 0 when there is nothing to review', async () => {
    expect(await run()).toBe(0);
    expect(output.join('\n')).toContain('Nothing to review');
  });

  it('finds an undefined variable, unless it is said to be known', async () => {
    write('api/one.bru', request('one', 'get', '{{host}}/orders/{{orderId}}'));
    expect(await run()).toBe(EXIT_STATUS.ERROR_CHECK_FINDINGS);
    expect(output.join('\n')).toContain('uses {{orderId}}, which nothing defines');
    expect(await run({ knownVars: ['orderId'] })).toBe(0);
  });

  it('compares with the routes read from the code of a project', async () => {
    write('server/app.js', 'const express = require(\'express\');\nconst app = express();\napp.get(\'/orders\', list);\napp.delete(\'/orders/:id\', remove);\n');
    expect(await run({ drift: '../server' })).toBe(EXIT_STATUS.ERROR_CHECK_FINDINGS);
    expect(output.join('\n')).toMatch(/DELETE \/orders\/:id.*app\.js:4.*no request calls it/);
  });

  it('compares fields, types and headers with an OpenAPI file, and prints JSON', async () => {
    write('openapi.json', JSON.stringify(DESCRIPTION));
    write('api/create.bru', request('create', 'post', '{{host}}/orders', '\nbody:json {\n  {"qty": "2", "nick": "x"}\n}\n', 'json'));
    expect(await run({ drift: '../openapi.json', format: 'json' })).toBe(EXIT_STATUS.ERROR_CHECK_FINDINGS);
    const { drift, problems } = JSON.parse(output.join('\n'));
    expect(problems).toEqual([]);
    expect(drift.findings).toEqual([{
      kind: 'contract',
      route: { method: 'POST', path: '/orders' },
      request: { name: 'create', folders: [], method: 'POST', url: '{{host}}/orders' },
      changes: [
        { change: 'missing', in: 'header', name: 'X-Tenant' },
        { change: 'missing', in: 'body', name: 'email' },
        { change: 'type', in: 'body', name: 'qty', expected: 'integer', actual: 'string' },
        { change: 'unknown', in: 'body', name: 'nick' }
      ]
    }]);

    await run({ drift: '../openapi.json' });
    expect(output.join('\n')).toContain('required header "X-Tenant" is missing');
  });

  it('counts a request file it cannot read', async () => {
    write('api/broken.bru', 'meta {');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await run()).toBe(EXIT_STATUS.ERROR_CHECK_FINDINGS);
  });

  it('says when there is nothing to compare with', async () => {
    fs.mkdirSync(at('empty'));
    await expect(run({ drift: '../nowhere' })).rejects.toThrow();
    expect(output.join('\n')).toContain('Not found');
    await expect(run({ drift: '../empty' })).rejects.toThrow();
    expect(output.join('\n')).toContain('No routes found');
  });
});
