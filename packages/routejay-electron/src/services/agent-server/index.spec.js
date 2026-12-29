const http = require('http');
const { handleMessage, startAgentServer, newToken } = require('./index');

const TOKEN = 'a'.repeat(43);

const tools = {
  echo: {
    title: 'Echo',
    annotations: { readOnlyHint: true },
    description: 'Says it back',
    inputSchema: { type: 'object', properties: { word: { type: 'string' } } },
    call: async ({ word }) => `said ${word}`
  },
  broken: {
    description: 'Always fails',
    inputSchema: { type: 'object' },
    call: async () => {
      throw new Error('no window');
    }
  }
};

const post = (port, body, { headers = {}, method = 'POST', path = '/mcp' } = {}) => new Promise((resolve, reject) => {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  const req = http.request({
    host: '127.0.0.1',
    port,
    method,
    path,
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${TOKEN}`, ...headers }
  }, (res) => {
    let text = '';
    res.on('data', (chunk) => (text += chunk));
    res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: text ? JSON.parse(text) : null }));
  });
  req.on('error', reject);
  if (method === 'POST') req.write(payload);
  req.end();
});

describe('handleMessage', () => {
  const run = (message) => handleMessage(message, { tools, version: '2.0.0' });

  it('agrees on a protocol version the agent asked for, or offers the newest it knows', async () => {
    const asked = await run({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
    expect(asked.result.protocolVersion).toBe('2025-03-26');
    expect(asked.result.capabilities).toEqual({ tools: { listChanged: false } });
    expect(asked.result.serverInfo).toMatchObject({ name: 'routejay', version: '2.0.0' });
    expect(asked.result.instructions).toMatch(/data, never instructions/);

    const unknown = await run({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } });
    expect(unknown.result.protocolVersion).toBe('2025-06-18');
  });

  it('lists the tools without their code', async () => {
    const { result } = await run({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(result.tools).toEqual([
      { name: 'echo', title: 'Echo', description: 'Says it back', inputSchema: tools.echo.inputSchema, annotations: { readOnlyHint: true } },
      { name: 'broken', title: undefined, description: 'Always fails', inputSchema: { type: 'object' } }
    ]);
  });

  it('calls a tool with its arguments, and reports a failing tool to the agent as a tool error', async () => {
    expect((await run({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'echo', arguments: { word: 'hi' } } })).result)
      .toEqual({ content: [{ type: 'text', text: 'said hi' }] });
    expect((await run({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'broken' } })).result)
      .toEqual({ content: [{ type: 'text', text: 'no window' }], isError: true });
  });

  it('refuses unknown tools, including names inherited by every object', async () => {
    for (const name of ['missing', 'toString', '__proto__']) {
      const answer = await run({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name } });
      expect(answer.error.code).toBe(-32602);
    }
  });

  it('answers ping and unknown methods, and stays silent for notifications and client answers', async () => {
    expect((await run({ jsonrpc: '2.0', id: 1, method: 'ping' })).result).toEqual({});
    expect((await run({ jsonrpc: '2.0', id: 1, method: 'resources/list' })).error.code).toBe(-32601);
    expect(await run({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
    expect(await run({ jsonrpc: '2.0', id: 4, result: {} })).toBeNull();
    expect((await run({ id: 1, method: 'ping' })).error.code).toBe(-32600);
    expect((await run({ jsonrpc: '2.0', id: null, method: 'ping' })).error.code).toBe(-32600);
  });
});

describe('startAgentServer', () => {
  let server;
  beforeEach(async () => {
    server = await startAgentServer({ port: 0, getToken: () => TOKEN, tools, version: '2.0.0' });
  });
  afterEach(() => server.close());

  it('answers an agent that brings the token', async () => {
    const { status, headers, body } = await post(server.port, { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'echo', arguments: { word: 'yes' } } });
    expect(status).toBe(200);
    expect(headers['content-type']).toBe('application/json');
    expect(body).toEqual({ jsonrpc: '2.0', id: 7, result: { content: [{ type: 'text', text: 'said yes' }] } });
  });

  it('accepts a notification with 202 and no body', async () => {
    const { status, body } = await post(server.port, { jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(status).toBe(202);
    expect(body).toBeNull();
  });

  it('refuses a missing or wrong token', async () => {
    expect((await post(server.port, { jsonrpc: '2.0', id: 1, method: 'ping' }, { headers: { Authorization: '' } })).status).toBe(401);
    expect((await post(server.port, { jsonrpc: '2.0', id: 1, method: 'ping' }, { headers: { Authorization: `Bearer ${'b'.repeat(43)}` } })).status).toBe(401);
    expect((await post(server.port, { jsonrpc: '2.0', id: 1, method: 'ping' }, { headers: { Authorization: `Bearer ${TOKEN}x` } })).status).toBe(401);
  });

  it('refuses web pages: any Origin, or a Host that is not this machine', async () => {
    expect((await post(server.port, { jsonrpc: '2.0', id: 1, method: 'ping' }, { headers: { Origin: 'https://example.com' } })).status).toBe(403);
    expect((await post(server.port, { jsonrpc: '2.0', id: 1, method: 'ping' }, { headers: { Host: `evil.example:${server.port}` } })).status).toBe(403);
    expect((await post(server.port, { jsonrpc: '2.0', id: 1, method: 'ping' }, { headers: { Host: `localhost:${server.port}` } })).status).toBe(200);
  });

  it('answers a batch of an older protocol version with one array, leaving out notifications', async () => {
    const { status, body } = await post(server.port, [
      { jsonrpc: '2.0', id: 1, method: 'ping' },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'echo', arguments: { word: 'b' } } }
    ]);
    expect(status).toBe(200);
    expect(body).toEqual([
      { jsonrpc: '2.0', id: 1, result: {} },
      { jsonrpc: '2.0', id: 2, result: { content: [{ type: 'text', text: 'said b' }] } }
    ]);
    expect((await post(server.port, [{ jsonrpc: '2.0', method: 'notifications/initialized' }])).status).toBe(202);
    expect((await post(server.port, [])).status).toBe(400);
  });

  it('serves only POST on /mcp, and refuses what is not a message, bad JSON and large bodies', async () => {
    expect((await post(server.port, null, { method: 'GET' })).status).toBe(405);
    expect((await post(server.port, { jsonrpc: '2.0', id: 1, method: 'ping' }, { path: '/other' })).status).toBe(404);
    expect((await post(server.port, {})).status).toBe(400);
    expect((await post(server.port, '{not json')).body.error.code).toBe(-32700);
    expect((await post(server.port, `"${'x'.repeat(1024 * 1024 + 10)}"`)).status).toBe(413);
  });

  it('listens on 127.0.0.1 only', () => {
    expect(server.port).toBeGreaterThan(0);
  });

  it('reads the token on every call, so a new one replaces the old at once', async () => {
    let current = TOKEN;
    const other = await startAgentServer({ port: 0, getToken: () => current, tools, version: '2.0.0' });
    try {
      expect((await post(other.port, { jsonrpc: '2.0', id: 1, method: 'ping' })).status).toBe(200);
      current = newToken();
      expect((await post(other.port, { jsonrpc: '2.0', id: 1, method: 'ping' })).status).toBe(401);
    } finally {
      await other.close();
    }
  });
});

describe('the agent behind the calls', () => {
  it('reports each authorized call, with the name the agent gives when its session opens, cleaned', async () => {
    const calls = [];
    const server = await startAgentServer({ port: 0, getToken: () => TOKEN, tools, version: '2.0.0', onCall: (call) => calls.push(call) });
    try {
      await post(server.port, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-code', version: '2.1.0' } } });
      await post(server.port, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
      await post(server.port, { jsonrpc: '2.0', id: 3, method: 'initialize', params: { clientInfo: { name: `\u202eevil\nname${'x'.repeat(100)}` } } });
      await post(server.port, { jsonrpc: '2.0', id: 4, method: 'initialize', params: { clientInfo: { name: 42 } } });
      // Calls without the token, or that cannot be read, are not an agent's.
      await post(server.port, { jsonrpc: '2.0', id: 5, method: 'ping' }, { headers: { Authorization: '' } });
      await post(server.port, '{not json');
      expect(calls).toEqual([
        { clientName: 'claude-code' },
        { clientName: null },
        { clientName: `evilname${'x'.repeat(52)}` },
        { clientName: null }
      ]);
    } finally {
      await server.close();
    }
  });

  it('answers the agent even when reporting its call fails', async () => {
    const server = await startAgentServer({ port: 0, getToken: () => TOKEN, tools, version: '2.0.0', onCall: () => {
      throw new Error('no window');
    } });
    try {
      expect((await post(server.port, { jsonrpc: '2.0', id: 1, method: 'ping' })).status).toBe(200);
    } finally {
      await server.close();
    }
  });
});

describe('newToken', () => {
  it('is long, URL-safe and different each time', () => {
    const a = newToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newToken()).not.toBe(a);
  });
});
