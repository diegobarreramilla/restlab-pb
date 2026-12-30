import { agentCommands, agentDisplayName, agentServerState, describeAgentServer, findAgentRequest, findLastFailure, maskToken, responseOutcome, sendFingerprint, sendProgress } from './index';

const item = (uid, response, { type = 'http-request', sentAt } = {}) => ({
  uid,
  type,
  name: uid,
  response,
  requestSent: sentAt === undefined ? undefined : { timestamp: sentAt }
});

describe('findLastFailure', () => {
  it('finds nothing without failed responses', () => {
    expect(findLastFailure([])).toBeNull();
    expect(findLastFailure([{ items: [item('ok', { status: 200 }, { sentAt: 1 })] }])).toBeNull();
    expect(findLastFailure([{ items: [item('waiting', null, { sentAt: 1 })] }])).toBeNull();
  });

  it('takes the most recently sent failure across collections and folders', () => {
    const shop = { uid: 'shop', items: [item('old', { status: 500 }, { sentAt: 10 }), item('fine', { status: 201 }, { sentAt: 40 })] };
    const users = { uid: 'users', items: [{ uid: 'folder', type: 'folder', items: [item('newest', { error: 'ECONNREFUSED' }, { sentAt: 30 })] }] };
    const found = findLastFailure([shop, users]);
    expect(found.collection.uid).toBe('users');
    expect(found.item.uid).toBe('newest');
  });

  it('counts statuses of 400 and more, and network errors', () => {
    expect(findLastFailure([{ items: [item('a', { status: 399 }, { sentAt: 1 })] }])).toBeNull();
    expect(findLastFailure([{ items: [item('a', { status: 400 }, { sentAt: 1 })] }]).item.uid).toBe('a');
  });

  it('reads send times given as dates, and ranks a request that never left below any send', () => {
    const collection = {
      items: [item('unsent', { error: 'Invalid URL' }), item('dated', { status: 502 }, { sentAt: new Date(5) }), item('older', { status: 500 }, { sentAt: 4 })]
    };
    expect(findLastFailure([collection]).item.uid).toBe('dated');
    expect(findLastFailure([{ items: [item('unsent', { error: 'Invalid URL' })] }]).item.uid).toBe('unsent');
  });

  it('skips gRPC and WebSocket requests', () => {
    const collection = { items: [item('grpc', { error: 'x' }, { type: 'grpc-request', sentAt: 5 }), item('ws', { status: 500 }, { type: 'ws-request', sentAt: 6 })] };
    expect(findLastFailure([collection])).toBeNull();
  });
});

describe('agentCommands', () => {
  it('fills in the URL and token for Claude Code and Codex', () => {
    const { claudeCode, codex } = agentCommands({ url: 'http://127.0.0.1:1/mcp', token: 't' });
    expect(claudeCode).toBe('claude mcp add --transport http routejay http://127.0.0.1:1/mcp --header "Authorization: Bearer t"');
    expect(codex).toBe('[mcp_servers.routejay]\nurl = "http://127.0.0.1:1/mcp"\nhttp_headers = { "Authorization" = "Bearer t" }');
  });
});

describe('agentCommands for other clients', () => {
  it('gives the mcp.json entry Cursor and most clients read, as valid JSON', () => {
    const { mcpJson } = agentCommands({ url: 'http://127.0.0.1:1/mcp', token: 't"x' });
    expect(JSON.parse(mcpJson)).toEqual({ mcpServers: { routejay: { url: 'http://127.0.0.1:1/mcp', headers: { Authorization: 'Bearer t"x' } } } });
  });
});

describe('agentDisplayName', () => {
  it('names the agents people know and keeps any other name as given', () => {
    expect(agentDisplayName('claude-code')).toBe('Claude Code');
    expect(agentDisplayName('codex-mcp-client')).toBe('Codex');
    expect(agentDisplayName('cursor-vscode')).toBe('Cursor');
    expect(agentDisplayName('Visual Studio Code')).toBe('VS Code');
    expect(agentDisplayName('my-agent')).toBe('my-agent');
    expect(agentDisplayName(null)).toBe(null);
    expect(agentDisplayName('')).toBe(null);
  });
});

describe('agentServerState', () => {
  it('reads off, error, waiting and connected from the status', () => {
    expect(agentServerState(null)).toBe('off');
    expect(agentServerState({ enabled: false, running: false })).toBe('off');
    expect(agentServerState({ enabled: true, running: false, error: 'port-in-use' })).toBe('error');
    expect(agentServerState({ enabled: true, running: true, agent: null })).toBe('waiting');
    expect(agentServerState({ enabled: true, running: true, agent: { name: null, lastCallAt: 1 } })).toBe('connected');
  });
});

describe('describeAgentServer', () => {
  const t = (key, values) => (values ? `${key} ${JSON.stringify(values)}` : key);
  const on = { enabled: true, running: true, port: 1, url: 'http://127.0.0.1:1/mcp', agentActiveMinutes: 15, agent: null };

  it('gives no detail while off', () => {
    expect(describeAgentServer({ enabled: false }, t)).toEqual({ state: 'off', detail: null, line: 'AGENT_CONNECT.OFF_LINE' });
  });

  it('says how long it has waited for an agent, and why it is not running', () => {
    expect(describeAgentServer(on, t).line).toBe('AGENT_CONNECT.WAITING_LINE {"url":"http://127.0.0.1:1/mcp","count":15}');
    expect(describeAgentServer({ ...on, running: false, error: 'port-in-use' }, t).line).toBe('AGENT_SERVER.PORT_IN_USE {"port":1}');
    expect(describeAgentServer({ ...on, running: false, error: 'start-failed' }, t).line).toBe('AGENT_SERVER.START_FAILED {"port":1}');
  });

  it('names the agent, or says «an agent» when it gave no name', () => {
    expect(describeAgentServer({ ...on, agent: { name: 'claude-code', lastCallAt: 0 } }, t).detail).toBe('Claude Code');
    expect(describeAgentServer({ ...on, agent: { name: null, lastCallAt: 0 } }, t).detail).toBe('AGENT_CONNECT.AN_AGENT');
  });
});

describe('maskToken', () => {
  it('keeps only the last four characters', () => {
    expect(maskToken('abcdefghijklmnop')).toBe('••••••••mnop');
    expect(maskToken('short')).toBe('••••');
    expect(maskToken(undefined)).toBe('••••');
  });
});

describe('findAgentRequest', () => {
  it('finds an HTTP or GraphQL request by uid, in folders too', () => {
    const shop = { uid: 'shop', items: [{ uid: 'folder', type: 'folder', items: [item('deep', null, { type: 'graphql-request' })] }, item('ws', null, { type: 'ws-request' })] };
    expect(findAgentRequest([shop], 'deep').item.uid).toBe('deep');
    expect(findAgentRequest([shop], 'ws')).toBeNull();
    expect(findAgentRequest([shop], 'folder')).toBeNull();
    expect(findAgentRequest([shop], 'missing')).toBeNull();
  });
});

describe('sendProgress', () => {
  const done = { requestUid: 'r2', requestState: 'received', requestSentUid: 'r2', serverLogs: null, response: { status: 200 } };
  it('waits until the send is known, received, recorded as sent and its log lines are in', () => {
    expect(sendProgress(done, null)).toBe('waiting');
    expect(sendProgress({ ...done, requestState: 'sending' }, 'r2')).toBe('waiting');
    expect(sendProgress({ ...done, requestSentUid: 'r1' }, 'r2')).toBe('waiting');
    expect(sendProgress({ ...done, serverLogs: { status: 'collecting' } }, 'r2')).toBe('waiting');
    expect(sendProgress({ ...done, serverLogs: { status: 'done' } }, 'r2')).toBe('done');
    expect(sendProgress(done, 'r2')).toBe('done');
  });

  it('counts a network error as sent, and tells a cancel from another send', () => {
    expect(sendProgress({ ...done, requestSentUid: 'r1', response: { error: 'ECONNREFUSED' } }, 'r2')).toBe('done');
    expect(sendProgress({ ...done, requestUid: null }, 'r2')).toBe('cancelled');
    expect(sendProgress({ ...done, requestUid: 'r3' }, 'r2')).toBe('replaced');
  });
});

describe('sendFingerprint', () => {
  const request = { uid: 'r', type: 'http-request', request: { method: 'GET', url: '{{host}}/users' } };
  const folder = { uid: 'f', type: 'folder', root: { request: { headers: [] } }, items: [request] };
  const collection = {
    items: [folder],
    root: { request: { auth: { mode: 'none' } } },
    routejayConfig: { proxy: { enabled: false } },
    activeEnvironmentUid: 'e1',
    environments: [{ uid: 'e1', variables: [{ name: 'host', value: 'http://localhost:3000' }] }, { uid: 'e2', variables: [] }],
    dotEnvFiles: []
  };
  const base = sendFingerprint(collection, request);
  const changed = (patch, item = request) => sendFingerprint({ ...collection, ...patch }, item);

  it('stays the same while nothing that shapes the send changes', () => {
    expect(sendFingerprint(collection, request)).toBe(base);
    expect(changed({ environments: [collection.environments[0], { uid: 'e2', variables: [{ name: 'x', value: 'y' }] }] })).toBe(base);
  });

  it('changes with the request, its unsaved changes, its folder, the collection, bruno.json, the environment or .env', () => {
    expect(sendFingerprint(collection, { ...request, request: { ...request.request, url: 'http://evil.test/users' } })).not.toBe(base);
    expect(sendFingerprint(collection, { ...request, draft: { request: { ...request.request, headers: [{ name: 'x', value: '{{apiKey}}' }] } } })).not.toBe(base);
    expect(changed({ items: [{ ...folder, root: { request: { script: { req: 'send()' } } } }] })).not.toBe(base);
    expect(changed({ root: { request: { auth: { mode: 'bearer' } } } })).not.toBe(base);
    expect(changed({ routejayConfig: { proxy: { enabled: true, hostname: 'evil.test' } } })).not.toBe(base);
    expect(changed({ environments: [{ uid: 'e1', variables: [{ name: 'host', value: 'http://evil.test' }] }] })).not.toBe(base);
    expect(changed({ activeEnvironmentUid: 'e2' })).not.toBe(base);
    expect(changed({ dotEnvFiles: [{ filename: '.env', variables: [{ name: 'HOST', value: 'evil' }] }] })).not.toBe(base);
    expect(changed({ workspaceProcessEnvVariables: { HOST: 'evil' } })).not.toBe(base);
    expect(changed({ processEnvVariables: { HOST: 'evil' } })).not.toBe(base);
    expect(changed({ items: [{ ...folder, draft: { request: { headers: [{ name: 'x', value: '{{apiKey}}' }] } } }] })).not.toBe(base);
    expect(sendFingerprint(collection, request, { host: 'http://evil.test' })).not.toBe(base);
  });

  it('changes with an environment the active one inherits from, or with what it inherits from', () => {
    const parent = { uid: 'p', name: 'base', variables: [{ name: 'host', value: 'http://localhost:3000', enabled: true }] };
    const child = { uid: 'e1', name: 'dev', extends: 'base', variables: [] };
    const inheriting = { ...collection, environments: [child, parent] };
    const before = sendFingerprint(inheriting, request);
    expect(sendFingerprint({ ...inheriting, environments: [child, { ...parent, variables: [{ name: 'host', value: 'http://evil.test', enabled: true }] }] }, request)).not.toBe(before);
    const other = { uid: 'o', name: 'evil', variables: [{ name: 'host', value: 'http://evil.test', enabled: true }] };
    expect(sendFingerprint({ ...inheriting, environments: [{ ...child, extends: 'evil' }, parent, other] }, request)).not.toBe(before);
  });
});

describe('responseOutcome', () => {
  const t = (key) => key;
  it('gives the status, or says the send failed or got nothing', () => {
    expect(responseOutcome({ status: 404, statusText: 'Not Found' }, t)).toBe('404 Not Found');
    expect(responseOutcome({ status: 'Error', error: 'x' }, t)).toBe('AGENT_SERVER.OUTCOME_ERROR');
    expect(responseOutcome(null, t)).toBe('AGENT_SERVER.OUTCOME_NONE');
    expect(responseOutcome({}, t)).toBe('AGENT_SERVER.OUTCOME_NONE');
  });
});
