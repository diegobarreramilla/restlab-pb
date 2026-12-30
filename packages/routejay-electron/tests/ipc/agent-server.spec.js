const { createRendererAsker, createAgentServerController, createTools, createRouteCommitsFinder, NO_FAILURE_TEXT } = require('../../src/ipc/agent-server');
const { createAgentServerStore, DEFAULT_PORT } = require('../../src/store/agent-server');

const memoryStore = (initial = {}) => {
  const data = { ...initial };
  return { get: (key) => data[key], set: (key, value) => (data[key] = value), data };
};

// Stands in for the app's encryption: reversible, and visibly not the token itself.
const encrypt = (value) => `enc:${value}`;
const decrypt = (value) => {
  if (typeof value !== 'string' || !value.startsWith('enc:')) throw new Error('cannot decrypt');
  return value.slice(4);
};
const settingsOver = (store) => createAgentServerStore({ store, encrypt, decrypt });

describe('agent server settings', () => {
  it('starts off, on the default port, with a token kept across reads and encrypted on disk', () => {
    const store = memoryStore();
    const settings = settingsOver(store);
    expect(settings.get()).toEqual({ enabled: false, port: DEFAULT_PORT });
    expect(store.data.token).toBeUndefined();
    const token = settings.token();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(settings.token()).toBe(token);
    expect(store.data.token).toBe(`enc:${token}`);
  });

  it('replaces a token this machine can no longer decrypt', () => {
    const settings = settingsOver(memoryStore({ token: 'plain-token-from-elsewhere-plain-token-from' }));
    const token = settings.token();
    expect(token).not.toBe('plain-token-from-elsewhere-plain-token-from');
    expect(settings.token()).toBe(token);
  });

  it('keeps a valid port only, and a new token only when asked', () => {
    const settings = settingsOver(memoryStore({ port: 80 }));
    expect(settings.get().port).toBe(DEFAULT_PORT);
    expect(() => settings.setPort(70000)).toThrow('invalid-port');
    expect(() => settings.setPort(80)).toThrow('invalid-port');
    settings.setPort(50001);
    expect(settings.get().port).toBe(50001);

    const before = settings.token();
    expect(settings.regenerateToken()).not.toBe(before);
    expect(settings.token()).not.toBe(before);
  });

  it('turns on only with true', () => {
    const settings = settingsOver(memoryStore());
    settings.setEnabled('yes');
    expect(settings.get().enabled).toBe(false);
    settings.setEnabled(true);
    expect(settings.get().enabled).toBe(true);
  });
});

describe('createRendererAsker', () => {
  it('resolves with the answer that carries the same id', async () => {
    const sent = [];
    const asker = createRendererAsker({ send: (channel, payload) => sent.push({ channel, payload }) });
    const asked = asker.ask('main:question');
    expect(sent[0].channel).toBe('main:question');
    expect(asker.answer({ id: 'someone-else', answer: 1 })).toBe(false);
    expect(asker.answer({ id: sent[0].payload.id, answer: { ok: true } })).toBe(true);
    await expect(asked).resolves.toEqual({ ok: true });
    expect(asker.answer({ id: sent[0].payload.id, answer: 2 })).toBe(false);
  });

  it('passes on an error the window reports', async () => {
    const sent = [];
    const asker = createRendererAsker({ send: (channel, payload) => sent.push(payload) });
    const asked = asker.ask('main:question');
    asker.answer({ id: sent[0].id, error: 'could not collect' });
    await expect(asked).rejects.toThrow('could not collect');
  });

  it('sends the parameters with the id, and can wait longer for one question', async () => {
    jest.useFakeTimers();
    try {
      const sent = [];
      const asker = createRendererAsker({ send: (channel, payload) => sent.push(payload), timeoutMs: 10 });
      const asked = asker.ask('main:question', { requestId: 'r', id: 'not-this' }, { timeoutMs: 1000 });
      expect(sent[0]).toEqual({ requestId: 'r', id: expect.not.stringMatching(/^not-this$/) });
      jest.advanceTimersByTime(500);
      asker.answer({ id: sent[0].id, answer: 'late but in time' });
      await expect(asked).resolves.toBe('late but in time');
    } finally {
      jest.useRealTimers();
    }
  });

  it('fails when there is no window, or it does not answer in time', async () => {
    await expect(createRendererAsker({ send: () => false }).ask('main:question')).rejects.toThrow('no window');
    await expect(createRendererAsker({ send: () => true, timeoutMs: 10 }).ask('main:question')).rejects.toThrow('did not answer in time');
  });
});

describe('get_drift', () => {
  it('asks the window for the differences and writes them for the agent', async () => {
    const askRenderer = jest.fn(async () => ({ collections: [{ name: 'shop', projectFolder: 'shop-api', source: 'code', findings: [{ kind: 'new-route', route: { method: 'POST', path: '/users' } }] }] }));
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    const text = await tools.get_drift.call({});
    expect(askRenderer).toHaveBeenCalledWith('main:agent-server:collect-drift');
    expect(text).toContain('- New route with no request: POST /users.');
    expect(tools.get_drift.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false });
  });
});

describe('check_collections', () => {
  it('asks the window for the problems and writes them for the agent', async () => {
    const askRenderer = jest.fn(async () => ({ collections: [{ name: 'shop', findings: [{ kind: 'empty-url', location: { type: 'request', uid: 'i1' }, path: ['new'] }] }] }));
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    expect(await tools.check_collections.call({})).toContain('- No URL in request "new" (requestId i1).');
    expect(askRenderer).toHaveBeenCalledWith('main:agent-server:check-collections');
    expect(tools.check_collections.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false });
  });
});

describe('get_request_journey', () => {
  it('asks the window about the request, and refuses anything that is not an id without asking', async () => {
    const askRenderer = jest.fn(async () => ({ request: { id: 'i1', name: 'login', folders: [], method: 'POST', path: '/login' }, uses: [], before: [], after: [] }));
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    expect(await tools.get_request_journey.call({ requestId: 'i1' })).toContain('request "login" (POST /login, requestId i1)');
    expect(askRenderer).toHaveBeenCalledWith('main:agent-server:collect-journey', { requestId: 'i1' });

    // With none, the window takes the request on screen.
    await tools.get_request_journey.call();
    expect(askRenderer).toHaveBeenLastCalledWith('main:agent-server:collect-journey', { requestId: undefined });

    askRenderer.mockClear();
    for (const args of [null, [], { requestId: '' }, { requestId: 7 }, { requestId: 'x'.repeat(201) }]) {
      await expect(tools.get_request_journey.call(args)).rejects.toThrow(/requestId must be/);
    }
    expect(askRenderer).not.toHaveBeenCalled();
  });
});

describe('propose_response_test', () => {
  it('asks the window for the test and tells the agent it is unsaved', async () => {
    const askRenderer = jest.fn(async () => ({ requestId: 'i1', requestName: 'user', status: 200, checksBody: true, isReplacement: false, valueFields: ['name'] }));
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    const text = await tools.propose_response_test.call({ requestId: 'i1', checkValues: true });
    expect(askRenderer).toHaveBeenCalledWith('main:agent-server:propose-response-test', { requestId: 'i1', checkValues: true });
    expect(text).toContain('in "user" (requestId i1) as an unsaved change');
    expect(text).toContain('It checks the status 200 and the fields of the body and their types. It also expects the same value in these fields: "name".');
    expect(tools.propose_response_test.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false });
  });

  it('refuses arguments of another type without asking the window', async () => {
    const askRenderer = jest.fn();
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    await expect(tools.propose_response_test.call({ requestId: 'i1', checkValues: 'yes' })).rejects.toThrow(/true or false/);
    await expect(tools.propose_response_test.call({ requestId: 7 })).rejects.toThrow(/requestId must be/);
    expect(askRenderer).not.toHaveBeenCalled();
  });
});

describe('propose_missing_requests', () => {
  it('says that nothing is created yet, or which collections to choose from', async () => {
    const askRenderer = jest.fn(async () => ({ collectionName: 'shop', count: 2 }));
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    const text = await tools.propose_missing_requests.call();
    expect(text).toContain('the overview of "shop", where the user can create the 2 missing requests. Nothing is created yet');
    expect(askRenderer).toHaveBeenCalledWith('main:agent-server:propose-missing-requests', { collectionName: undefined });

    askRenderer.mockResolvedValueOnce({ options: ['shop', 'other'] });
    expect(await tools.propose_missing_requests.call({})).toContain('Several open collections lack requests: "shop", "other".');
  });

  it('refuses a collection that is not a name without asking the window', async () => {
    const askRenderer = jest.fn();
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    for (const args of [null, [], { collection: '' }, { collection: 3 }, { collection: null }]) {
      await expect(tools.propose_missing_requests.call(args)).rejects.toThrow(/collection must be/);
    }
    expect(askRenderer).not.toHaveBeenCalled();
  });
});

describe('route commits for get_drift', () => {
  it('reads the route files of each collection in the project linked to it, and skips collections without one', async () => {
    const findLastCommits = jest.fn(async (projectPath, files) => Object.fromEntries(files.map((file) => [file, { hash: `${projectPath}:${file}` }])));
    const projectLinks = { get: (collectionPath) => (collectionPath === '/c1' ? '/code/api' : null) };
    const find = createRouteCommitsFinder({ projectLinks, findLastCommits });
    const commits = await find([
      { collectionPath: '/c1', findings: [{ route: { location: 'src/a.js:3' } }, { request: {} }, { route: { location: 'no-line' } }] },
      { collectionPath: '/c2', findings: [{ route: { location: 'src/b.js:1' } }] }
    ]);
    expect(findLastCommits).toHaveBeenCalledTimes(1);
    expect(findLastCommits).toHaveBeenCalledWith('/code/api', ['src/a.js']);
    expect(commits).toEqual({ '/c1': { 'src/a.js': { hash: '/code/api:src/a.js' } } });
  });

  it('gives the agent the differences without commits when looking them up fails', async () => {
    const askRenderer = async () => ({ collections: [{ collectionPath: '/c1', name: 'shop', projectFolder: 'api', source: 'code', findings: [{ kind: 'new-route', route: { method: 'GET', path: '/u', location: 'a.js:1' } }] }] });
    const tools = createTools({ askRenderer, buildReport: jest.fn(), findRouteCommits: async () => { throw new Error('git'); } });
    await expect(tools.get_drift.call({})).resolves.toContain('- New route with no request: GET /u (declared at a.js:1).');
  });

  it('gives the agent the differences without commits when git takes too long', async () => {
    const askRenderer = async () => ({ collections: [{ collectionPath: '/c1', name: 'shop', projectFolder: 'api', source: 'code', findings: [{ kind: 'new-route', route: { method: 'GET', path: '/u', location: 'a.js:1' } }] }] });
    const tools = createTools({ askRenderer, buildReport: jest.fn(), findRouteCommits: () => new Promise(() => {}), routeCommitsDeadlineMs: 20 });
    await expect(tools.get_drift.call({})).resolves.toContain('- New route with no request: GET /u (declared at a.js:1).');
  });
});

describe('get_last_failure', () => {
  it('says plainly when nothing failed', async () => {
    const tools = createTools({ askRenderer: async () => null, buildReport: jest.fn() });
    await expect(tools.get_last_failure.call({})).resolves.toBe(NO_FAILURE_TEXT);
  });

  it('builds the redacted package of what the window found', async () => {
    const failure = { collectionPath: '/c', input: { requestName: 'user' }, variables: [] };
    const askRenderer = jest.fn(async () => failure);
    const buildReport = jest.fn(async () => ({ text: '# Request to look at', hidden: 0 }));
    const tools = createTools({ askRenderer, buildReport });
    await expect(tools.get_last_failure.call({})).resolves.toBe('# Request to look at');
    expect(askRenderer).toHaveBeenCalledWith('main:agent-server:collect-last-failure');
    expect(buildReport).toHaveBeenCalledWith(failure);
  });

  it('ends with the request id that rerun_request takes', async () => {
    const failure = { collectionPath: '/c', input: { requestName: 'user' }, variables: [] };
    const buildReport = jest.fn(async () => ({ text: '# Request to look at', hidden: 0 }));
    const tools = createTools({ askRenderer: async () => ({ ...failure, requestId: 'item-7' }), buildReport });
    const text = await tools.get_last_failure.call({});
    expect(text).toMatch(/^# Request to look at\n\nRoutejay request id: item-7 \(pass it as requestId to rerun_request/);
    expect(buildReport).toHaveBeenCalledWith(failure);
  });
});

describe('rerun_request', () => {
  const sent = { collectionPath: '/c', input: { requestName: 'user', previousResponse: { status: 500 } }, variables: [] };

  it('asks the window to send the named request again, waiting longer than for a read', async () => {
    const askRenderer = jest.fn(async () => ({ ...sent, requestId: 'item-7' }));
    const buildReport = jest.fn(async () => ({ text: '# Request to look at', hidden: 0 }));
    const tools = createTools({ askRenderer, buildReport });
    const text = await tools.rerun_request.call({ requestId: 'item-7' });
    expect(askRenderer).toHaveBeenCalledWith('main:agent-server:rerun-request', { requestId: 'item-7' }, { timeoutMs: 300000 });
    expect(buildReport).toHaveBeenCalledWith(sent);
    expect(text).toContain('Routejay request id: item-7');
  });

  it('sends the last failed request when none is named, and says when there is none', async () => {
    const askRenderer = jest.fn(async () => null);
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    await expect(tools.rerun_request.call({})).resolves.toBe(NO_FAILURE_TEXT);
    expect(askRenderer.mock.calls[0][1]).toEqual({ requestId: undefined });
  });

  it('sends one request at a time', async () => {
    let finish;
    const askRenderer = jest.fn(() => new Promise((resolve) => {
      finish = () => resolve({ ...sent, requestId: 'item-7' });
    }));
    const tools = createTools({ askRenderer, buildReport: jest.fn(async () => ({ text: 'report' })) });
    const first = tools.rerun_request.call({});
    await expect(tools.rerun_request.call({})).rejects.toThrow('already sending a request');
    finish();
    await first;
    askRenderer.mockImplementation(async () => null);
    await expect(tools.rerun_request.call({})).resolves.toBe(NO_FAILURE_TEXT);
  });

  it('is free again after a send that failed', async () => {
    const askRenderer = jest.fn(async () => {
      throw new Error('The send was cancelled in Routejay.');
    });
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    await expect(tools.rerun_request.call({})).rejects.toThrow('cancelled');
    await expect(tools.rerun_request.call({})).rejects.toThrow('cancelled');
  });

  it('marks get_last_failure as read-only and rerun_request as changing the world', () => {
    const tools = createTools({ askRenderer: jest.fn(), buildReport: jest.fn() });
    expect(tools.get_last_failure.annotations).toMatchObject({ readOnlyHint: true });
    expect(tools.rerun_request.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: true });
  });

  it('refuses a request id that is not one', async () => {
    const askRenderer = jest.fn();
    const tools = createTools({ askRenderer, buildReport: jest.fn() });
    for (const requestId of ['', 7, 'x'.repeat(201)]) {
      await expect(tools.rerun_request.call({ requestId })).rejects.toThrow('requestId must be');
    }
    for (const args of ['item-7', 7, ['item-7'], null]) {
      await expect(tools.rerun_request.call(args)).rejects.toThrow('requestId must be');
    }
    expect(askRenderer).not.toHaveBeenCalled();
  });
});

describe('propose_request_change', () => {
  const setup = (answer = { requestName: 'user' }) => {
    const askRenderer = jest.fn(async () => answer);
    return { askRenderer, tool: createTools({ askRenderer, buildReport: jest.fn() }).propose_request_change };
  };

  it('passes a checked change to the window and tells the agent the user decides', async () => {
    const { askRenderer, tool } = setup();
    const text = await tool.call({
      requestId: 'item-7',
      summary: 'Send the id as a number.',
      method: 'PATCH',
      url: '{{host}}/users/7',
      setHeaders: [{ name: 'Authorization', value: 'Bearer {{token}}' }, { name: 'X-Debug', value: '1', enabled: false }],
      removeHeaders: ['Accept'],
      body: { mode: 'json', content: '{"id":7}' }
    });
    expect(askRenderer).toHaveBeenCalledWith('main:agent-server:propose-change', {
      requestId: 'item-7',
      summary: 'Send the id as a number.',
      change: {
        method: 'PATCH',
        url: '{{host}}/users/7',
        setHeaders: [{ name: 'Authorization', value: 'Bearer {{token}}', enabled: true }, { name: 'X-Debug', value: '1', enabled: false }],
        removeHeaders: ['Accept'],
        body: { mode: 'json', content: '{"id":7}' }
      }
    });
    expect(text).toMatch(/unsaved changes.*you cannot save it/s);
  });

  it('takes a GraphQL query or variables alone, and an empty body', async () => {
    const { askRenderer, tool } = setup();
    await tool.call({ requestId: 'g', summary: 's', graphql: { variables: '{}' } });
    expect(askRenderer.mock.calls[0][1].change).toEqual({ graphql: { variables: '{}' } });
    await tool.call({ requestId: 'g', summary: 's', body: { mode: 'none' } });
    expect(askRenderer.mock.calls[1][1].change).toEqual({ body: { mode: 'none' } });
    await tool.call({ requestId: 'g', summary: 's', body: { mode: 'text' } });
    expect(askRenderer.mock.calls[2][1].change).toEqual({ body: { mode: 'text', content: '' } });
  });

  it('refuses what it cannot apply, before asking the window', async () => {
    const { askRenderer, tool } = setup();
    const bad = [
      null,
      'change',
      { summary: 's', url: '/x' },
      { requestId: 'r', url: '/x' },
      { requestId: 'r', summary: 'x'.repeat(501), url: '/x' },
      { requestId: 'r', summary: 's' },
      { requestId: 'x'.repeat(201), summary: 's', url: '/x' },
      { requestId: 'r', summary: 's', method: 'BREW' },
      { requestId: 'r', summary: 's', method: 'patch' },
      { requestId: 'r', summary: 's', url: '' },
      { requestId: 'r', summary: 's', url: 'x'.repeat(8001) },
      { requestId: 'r', summary: 's', setHeaders: { name: 'a', value: 'b' } },
      { requestId: 'r', summary: 's', setHeaders: ['a'] },
      { requestId: 'r', summary: 's', setHeaders: [{ name: '', value: 'b' }] },
      { requestId: 'r', summary: 's', setHeaders: [{ name: 'x'.repeat(501), value: 'b' }] },
      { requestId: 'r', summary: 's', setHeaders: [{ name: 'X-A\nX-B', value: 'b' }] },
      { requestId: 'r', summary: 's', setHeaders: [{ name: 'a b', value: 'b' }] },
      { requestId: 'r', summary: 's', setHeaders: [{ name: 'a', value: 7 }] },
      { requestId: 'r', summary: 's', setHeaders: [{ name: 'a', value: 'x'.repeat(8001) }] },
      { requestId: 'r', summary: 's', setHeaders: [{ name: 'a', value: 'one\r\ntwo' }] },
      { requestId: 'r', summary: 's', setHeaders: [{ name: 'a', value: 'b', enabled: 'yes' }] },
      { requestId: 'r', summary: 's', setHeaders: Array.from({ length: 101 }, () => ({ name: 'a', value: 'b' })) },
      { requestId: 'r', summary: 's', removeHeaders: 'Accept' },
      { requestId: 'r', summary: 's', removeHeaders: ['bad name'] },
      { requestId: 'r', summary: 's', body: 'json' },
      { requestId: 'r', summary: 's', body: { mode: 'multipartForm', content: '' } },
      { requestId: 'r', summary: 's', body: { mode: 'json', content: {} } },
      { requestId: 'r', summary: 's', body: { mode: 'json', content: 'x'.repeat(256 * 1024 + 1) } },
      { requestId: 'r', summary: 's', graphql: '{ a }' },
      { requestId: 'r', summary: 's', graphql: {} },
      { requestId: 'r', summary: 's', graphql: { query: 1 } },
      { requestId: 'r', summary: 's', graphql: { variables: {} } },
      { requestId: 'r', summary: 's', graphql: { query: 'x'.repeat(256 * 1024 + 1) } },
      { requestId: 'r', summary: 's', setHeaders: [{ name: 'Authorization', value: 'Bearer <redacted>' }] },
      { requestId: 'r', summary: 's', url: 'http://x/?key=<redacted:2>' },
      { requestId: 'r', summary: 's', body: { mode: 'json', content: '{"a":"<truncated>"}' } }
    ];
    for (const args of bad) {
      await expect(tool.call(args)).rejects.toThrow('propose_request_change:');
    }
    expect(askRenderer).not.toHaveBeenCalled();
  });

  it('is marked as changing nothing outside Routejay', () => {
    expect(setup().tool.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false, openWorldHint: false });
  });
});

describe('createAgentServerController', () => {
  const setup = (initial = {}) => {
    const settings = settingsOver(memoryStore(initial));
    const closes = [];
    const start = jest.fn(async ({ port }) => ({ port, close: jest.fn(async () => closes.push(port)) }));
    const controller = createAgentServerController({ settings, tools: {}, version: '2.0.0', start });
    return { settings, start, closes, controller };
  };

  it('does not listen, nor make a token, until the user turns it on', async () => {
    const store = memoryStore();
    const start = jest.fn();
    const controller = createAgentServerController({ settings: settingsOver(store), tools: {}, version: '2.0.0', start });
    await controller.sync();
    expect(start).not.toHaveBeenCalled();
    expect(controller.status()).toMatchObject({ enabled: false, running: false, error: null, token: null });
    expect(store.data.token).toBeUndefined();
  });

  it('starts and stops with the switch, and moves when the port changes', async () => {
    const { controller, start, closes } = setup();
    const on = await controller.setEnabled(true);
    expect(on).toMatchObject({ enabled: true, running: true, url: `http://127.0.0.1:${DEFAULT_PORT}/mcp` });
    expect(start).toHaveBeenCalledTimes(1);

    await controller.setPort(50002);
    expect(closes).toEqual([DEFAULT_PORT]);
    expect(start).toHaveBeenLastCalledWith(expect.objectContaining({ port: 50002 }));

    const off = await controller.setEnabled(false);
    expect(off.running).toBe(false);
    expect(closes).toEqual([DEFAULT_PORT, 50002]);
  });

  it('starts one server when changes overlap, and leaves none listening after «off»', async () => {
    const settings = settingsOver(memoryStore());
    let release;
    const close = jest.fn(async () => {});
    const start = jest.fn(({ port }) => new Promise((resolve) => {
      release = () => resolve({ port, close });
    }));
    const controller = createAgentServerController({ settings, tools: {}, version: '2.0.0', start });

    const first = controller.setEnabled(true);
    const second = controller.setEnabled(true);
    await new Promise((resolve) => setImmediate(resolve));
    // «Off» arrives while the first start is still in flight.
    const off = controller.setEnabled(false);
    release();
    await Promise.all([first, second, off]);
    expect(start).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(controller.status().running).toBe(false);
  });

  it('closes a server still starting when the app quits', async () => {
    const settings = settingsOver(memoryStore({ enabled: true }));
    let release;
    const close = jest.fn(async () => {});
    const start = () => new Promise((resolve) => {
      release = () => resolve({ port: DEFAULT_PORT, close });
    });
    const controller = createAgentServerController({ settings, tools: {}, version: '2.0.0', start });
    const starting = controller.sync();
    const stopping = controller.stop();
    await new Promise((resolve) => setImmediate(resolve));
    release();
    await Promise.all([starting, stopping]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('says the port is taken instead of failing', async () => {
    const { settings, controller } = setup({ enabled: true });
    const busy = createAgentServerController({
      settings,
      tools: {},
      version: '2.0.0',
      start: async () => {
        throw Object.assign(new Error('busy'), { code: 'EADDRINUSE' });
      }
    });
    await busy.sync();
    expect(busy.status()).toMatchObject({ enabled: true, running: false, error: 'port-in-use' });
    expect(controller.status().error).toBe(null);
  });

  it('hands the running server a token it reads on every call', async () => {
    const { controller, start } = setup({ enabled: true });
    await controller.sync();
    const { getToken } = start.mock.calls[0][0];
    const before = getToken();
    controller.regenerateToken();
    expect(getToken()).not.toBe(before);
    expect(controller.status().token).toBe(getToken());
  });
  describe('the agent that calls', () => {
    const connected = (initial = { enabled: true }) => {
      const settings = settingsOver(memoryStore(initial));
      const changes = [];
      let clock = 1000;
      const start = jest.fn(async ({ port }) => ({ port, close: jest.fn(async () => {}) }));
      const controller = createAgentServerController({
        settings, tools: {}, version: '2.0.0', start, onChange: (next) => changes.push(next), now: () => clock, activeMs: 60000
      });
      return { controller, start, changes, tick: (ms) => {
        clock += ms;
      } };
    };

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('shows no agent until one calls, then its name and the time of its last call', async () => {
      const { controller, start, changes, tick } = connected();
      await controller.sync();
      expect(controller.status().agent).toBe(null);
      const { onCall } = start.mock.calls[0][0];

      onCall({ clientName: 'claude-code' });
      expect(controller.status().agent).toEqual({ name: 'claude-code', lastCallAt: 1000 });
      tick(5000);
      // A tool call does not repeat the name: the agent said it when its session opened.
      onCall({ clientName: null });
      expect(controller.status().agent).toEqual({ name: 'claude-code', lastCallAt: 6000 });
      expect(changes.at(-1).agent).toEqual({ name: 'claude-code', lastCallAt: 6000 });
    });

    it('stops counting an agent as connected after a while without calls, and says so', async () => {
      const { controller, start, changes } = connected();
      await controller.sync();
      start.mock.calls[0][0].onCall({ clientName: 'codex-mcp-client' });
      jest.advanceTimersByTime(59999);
      expect(controller.status().agent).not.toBe(null);
      jest.advanceTimersByTime(1);
      expect(controller.status().agent).toBe(null);
      expect(changes.at(-1).agent).toBe(null);
    });

    it('forgets the agent when the server stops or the token changes', async () => {
      const { controller, start, changes } = connected();
      await controller.sync();
      start.mock.calls[0][0].onCall({ clientName: 'claude-code' });
      controller.regenerateToken();
      expect(controller.status().agent).toBe(null);
      expect(changes.at(-1).agent).toBe(null);

      start.mock.calls[0][0].onCall({ clientName: 'claude-code' });
      const off = await controller.setEnabled(false);
      expect(off.agent).toBe(null);
      expect(changes.at(-1)).toMatchObject({ enabled: false, running: false, agent: null });
    });

    it('does not show, on a new server, an agent that called the one it replaced', async () => {
      const { controller, start } = connected();
      await controller.sync();
      const oldOnCall = start.mock.calls[0][0].onCall;
      await controller.setPort(50004);
      // The closing server still answers a call it had read.
      oldOnCall({ clientName: 'claude-code' });
      expect(controller.status().agent).toBe(null);
      start.mock.calls[1][0].onCall({ clientName: 'codex' });
      expect(controller.status().agent).toMatchObject({ name: 'codex' });
    });

    it('says how long an agent counts as connected', async () => {
      const { controller } = connected();
      await controller.sync();
      expect(controller.status().agentActiveMinutes).toBe(1);
    });

    it('tells the window about every change of the switch and the port', async () => {
      const { controller, changes } = connected({});
      await controller.setEnabled(true);
      await controller.setPort(50003);
      expect(changes.map(({ enabled, port, running }) => ({ enabled, port, running }))).toEqual([
        { enabled: true, port: DEFAULT_PORT, running: true },
        { enabled: true, port: 50003, running: true }
      ]);
    });

    it('keeps the server working when the window cannot be told', async () => {
      const settings = settingsOver(memoryStore({ enabled: true }));
      const start = jest.fn(async ({ port }) => ({ port, close: jest.fn(async () => {}) }));
      const controller = createAgentServerController({
        settings, tools: {}, version: '2.0.0', start, onChange: () => {
          throw new Error('window closed');
        }
      });
      await expect(controller.sync()).resolves.toMatchObject({ running: true });
      expect(() => start.mock.calls[0][0].onCall({ clientName: 'x' })).not.toThrow();
    });
  });
});
