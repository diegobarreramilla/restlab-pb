const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { describe, it, expect, beforeAll, afterAll } = require('@jest/globals');
const ScriptRuntime = require('../src/runtime/script-runtime');
const { loader: quickJsLoader } = require('../src/sandbox/quickjs');

// Safe Mode scripts reach the network, never a socket of this machine such as /var/run/docker.sock.
describe('request options of a Safe Mode script', () => {
  let folder;
  let socketPath;
  let baseUrl;
  let socketServer;
  let webServer;
  let socketHits = 0;

  const run = async (call, certsAndProxyConfig) => {
    const script = `
      let answer;
      try { const res = await ${call}; answer = 'sent ' + JSON.stringify(res.data); }
      catch (error) { answer = 'refused ' + error.message; }
      bru.setVar('answer', answer);`;
    const request = { url: baseUrl, method: 'GET', headers: {}, certsAndProxyConfig };
    const result = await new ScriptRuntime({ runtime: 'quickjs' }).runRequestScript(script, request, {}, {}, folder, () => {}, {}, {}, null, 'col');
    return result.runtimeVariables.answer;
  };

  beforeAll(async () => {
    await quickJsLoader();
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'request-options-'));
    socketPath = process.platform === 'win32' ? `\\\\.\\pipe\\request-options-${process.pid}` : path.join(folder, 'local.sock');
    socketServer = http.createServer((req, res) => {
      socketHits += 1;
      res.end('"private"');
    });
    webServer = http.createServer((req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ url: req.url }));
    });
    await new Promise((resolve) => socketServer.listen(socketPath, resolve));
    await new Promise((resolve) => webServer.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${webServer.address().port}`;
  });

  afterAll(() => {
    socketServer.close();
    webServer.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });

  it.each([
    ['axios(options)', (options) => `axios(${options})`],
    ['axios(url, options)', (options) => `axios('http://localhost/x', ${options})`],
    ['axios.get', (options) => `axios.get('http://localhost/x', ${options})`],
    ['axios.post', (options) => `axios.post('http://localhost/x', {}, ${options})`],
    ['require(\'axios\')', (options) => `require('axios').delete('http://localhost/x', ${options})`],
    ['bru.sendRequest', (options) => `bru.sendRequest(${options})`]
  ])('refuses a local socket in %s', async (name, call) => {
    const answer = await run(call(`{ url: 'http://localhost/x', socketPath: ${JSON.stringify(socketPath)} }`));

    expect(answer).toMatch(/^refused .*Safe Mode/);
    expect(socketHits).toBe(0);
  });

  it('does not pass the socket through the HTTP/2 options', async () => {
    await run(`axios.get('http://127.0.0.1:1/x', { httpVersion: 2, http2Options: { path: ${JSON.stringify(socketPath)} } })`);
    expect(socketHits).toBe(0);
  });

  it('sends ordinary requests as before', async () => {
    expect(await run(`axios.get('/a', { baseURL: '${baseUrl}', params: { q: 1 } })`)).toBe('sent {"url":"/a?q=1"}');
    expect(await run(`bru.sendRequest({ url: '${baseUrl}/b', method: 'POST', data: { a: 1 } })`)).toBe('sent {"url":"/b"}');
    expect(await run(`bru.sendRequest('${baseUrl}/c')`)).toBe('sent {"url":"/c"}');
  });

  it('asks about the address the call goes to, wherever its base is given', async () => {
    const asked = [];
    const beforeSend = ({ url }) => {
      asked.push(url);
      throw new Error('not sent');
    };
    await run(`axios.post('/x', {}, { baseURL: 'https://production.test' })`, { beforeSend });
    await run(`axios.put('https://a.test', {}, { baseURL: 'https://production.test/', allowAbsoluteUrls: false })`, { beforeSend });
    expect(asked).toEqual(['https://production.test/x', 'https://production.test/https://a.test']);
  });
});
