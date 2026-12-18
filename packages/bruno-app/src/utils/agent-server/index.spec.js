import { agentCommands, findLastFailure, maskToken } from './index';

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
    expect(claudeCode).toBe('claude mcp add --transport http restlab http://127.0.0.1:1/mcp --header "Authorization: Bearer t"');
    expect(codex).toBe('[mcp_servers.restlab]\nurl = "http://127.0.0.1:1/mcp"\nhttp_headers = { "Authorization" = "Bearer t" }');
  });
});

describe('maskToken', () => {
  it('keeps only the last four characters', () => {
    expect(maskToken('abcdefghijklmnop')).toBe('••••••••mnop');
    expect(maskToken('short')).toBe('••••');
    expect(maskToken(undefined)).toBe('••••');
  });
});
