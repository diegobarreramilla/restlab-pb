const { createRendererAsker, createAgentServerController, createTools, NO_FAILURE_TEXT } = require('../../src/ipc/agent-server');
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

  it('fails when there is no window, or it does not answer in time', async () => {
    await expect(createRendererAsker({ send: () => false }).ask('main:question')).rejects.toThrow('no window');
    await expect(createRendererAsker({ send: () => true, timeoutMs: 10 }).ask('main:question')).rejects.toThrow('did not answer in time');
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
});
