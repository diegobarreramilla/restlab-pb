// The assistant rewrites whole files from a redacted copy. Applying the result must never replace a
// real value with a placeholder, so each handler restores what it hid before returning.
const handlers = {};

jest.mock('electron', () => ({
  ipcMain: {
    handle: jest.fn((channel, fn) => { handlers[channel] = fn; }),
    on: jest.fn((channel, fn) => { handlers[channel] = fn; })
  }
}));

const mockStreamText = jest.fn();
const mockGenerateText = jest.fn();
jest.mock('ai', () => ({
  streamText: (...args) => mockStreamText(...args),
  generateText: (...args) => mockGenerateText(...args),
  stepCountIs: jest.fn()
}));

let mockPreferences;
jest.mock('../../store/preferences', () => ({
  getPreferences: () => mockPreferences
}));
jest.mock('../../store/ai-keys', () => ({
  aiKeyStore: {
    hasKey: jest.fn(() => true),
    getKey: jest.fn(() => 'sk-test'),
    setKey: jest.fn(),
    clearKey: jest.fn()
  }
}));

const registerAiIpc = require('./index');
const registerAutocompleteIpc = require('./autocomplete');

const SECRET = 'hunter2hunter2';

const enabledPreferences = (overrides = {}) => ({
  ai: {
    enabled: true,
    providers: { openai: { enabled: true } },
    models: {},
    defaultModel: 'gpt-4o-mini',
    openaiCompatibleEndpoints: [],
    autocomplete: { enabled: true, model: '', triggerMode: 'debounced' },
    security: {},
    ...overrides
  }
});

const streamOf = (text) => ({
  fullStream: (async function* () {
    yield { type: 'text-delta', text };
  })()
});

describe('script generation', () => {
  let promptSeenByModel;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(handlers).forEach((key) => delete handlers[key]);
    mockPreferences = enabledPreferences();
    registerAiIpc({ webContents: { isDestroyed: () => false, send: jest.fn() } });

    // A model that returns the existing script with one line added.
    mockStreamText.mockImplementation((args) => {
      promptSeenByModel = args.prompt;
      const existing = args.prompt.match(/```js\n([\s\S]*?)\n```/)[1];
      return streamOf(`\`\`\`js\n${existing}\nconsole.log('done');\n\`\`\``);
    });
  });

  it('keeps the real value in the rewritten script and never shows it to the model', async () => {
    const result = await handlers['renderer:ai-generate-script']({}, {
      scriptType: 'pre-request',
      prompt: 'log when done',
      currentScript: `const apiKey = '${SECRET}';\nconst page = 2;`,
      model: 'gpt-4o-mini'
    });

    expect(promptSeenByModel).not.toContain(SECRET);
    expect(promptSeenByModel).toContain('const page = 2;');
    expect(result.content).toBe(`const apiKey = '${SECRET}';\nconst page = 2;\nconsole.log('done');`);
  });

  it('sends the script as it is when body redaction is switched off', async () => {
    mockPreferences = enabledPreferences({ security: { redactBody: false } });

    const result = await handlers['renderer:ai-generate-script']({}, {
      scriptType: 'pre-request',
      prompt: 'log when done',
      currentScript: `const apiKey = '${SECRET}';`,
      model: 'gpt-4o-mini'
    });

    expect(promptSeenByModel).toContain(SECRET);
    expect(result.content).toContain(`const apiKey = '${SECRET}';`);
  });
});

describe('autocomplete', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(handlers).forEach((key) => delete handlers[key]);
    mockPreferences = enabledPreferences();
    registerAutocompleteIpc();
  });

  it('hides the code around the cursor from the model and restores values it echoes back', async () => {
    let promptSeenByModel;
    mockGenerateText.mockImplementation(async (args) => {
      promptSeenByModel = args.prompt;
      return { text: '\'<redacted:1>\'' };
    });

    const result = await handlers['renderer:ai-autocomplete']({}, {
      requestId: 'r1',
      scriptType: 'pre-request',
      prefix: `const apiKey = '${SECRET}';\nconst copy = `
    });

    expect(promptSeenByModel).not.toContain(SECRET);
    expect(promptSeenByModel).toContain('<redacted:1>');
    expect(result.suggestion).toContain(SECRET);
  });
});

describe('script generation preview', () => {
  const params = (overrides = {}) => ({
    scriptType: 'pre-request',
    prompt: 'log when done',
    currentScript: `const apiKey = '${SECRET}';\nconst page = 2;`,
    requestContext: { method: 'GET', url: `https://api.example.com/items?api_key=${SECRET}` },
    variables: [{ name: 'baseUrl', value: 'https://api.example.com', scope: 'env', secret: false }],
    model: 'gpt-4o-mini',
    ...overrides
  });

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(handlers).forEach((key) => delete handlers[key]);
    mockPreferences = enabledPreferences();
    registerAiIpc({ webContents: { isDestroyed: () => false, send: jest.fn() } });
    mockStreamText.mockImplementation(() => streamOf('```js\nconsole.log(1);\n```'));
  });

  it('shows exactly what generation sends', async () => {
    const preview = await handlers['renderer:ai-generate-preview']({}, params());
    await handlers['renderer:ai-generate-script']({}, params());

    const sent = mockStreamText.mock.calls[0][0];
    expect(preview.sections.find((s) => s.kind === 'instructions').text).toBe(sent.system);
    expect(preview.sections.filter((s) => s.kind !== 'instructions').map((s) => s.text).join('\n\n')).toBe(sent.prompt);
  });

  it('hides credentials, counts them and titles each piece', async () => {
    const preview = await handlers['renderer:ai-generate-preview']({}, params());

    expect(preview.sections.map((s) => s.text).join('\n')).not.toContain(SECRET);
    expect(preview.sections.map((s) => s.title)).toEqual([
      'Instructions to the assistant',
      'The request',
      'Variable names',
      'Existing Code',
      'Your request'
    ]);
    expect(preview.sections.find((s) => s.id === 'existing-content').hidden).toBe(1);
    expect(preview.totals.hidden).toBeGreaterThanOrEqual(2);
  });

  it('works while the prompt is still empty, because the user opens it before typing', async () => {
    const preview = await handlers['renderer:ai-generate-preview']({}, params({ prompt: '' }));

    expect(preview.error).toBeUndefined();
    expect(preview.sections.find((s) => s.id === 'user-request').text).toBe('User Request\n');
  });

  it('lists what generation may ask for on demand', async () => {
    const preview = await handlers['renderer:ai-generate-preview']({}, params());

    expect(preview.onDemand.map((tool) => tool.name)).toEqual(['read_response', 'search_variables']);
  });

  it('refuses an unknown kind of script, and does not call the model', async () => {
    const preview = await handlers['renderer:ai-generate-preview']({}, params({ scriptType: 'nope' }));

    expect(preview.error).toMatch(/Unknown scriptType/);
    expect(mockStreamText).not.toHaveBeenCalled();
  });

  it('refuses while AI is turned off', async () => {
    mockPreferences = enabledPreferences({ enabled: false });

    const preview = await handlers['renderer:ai-generate-preview']({}, params());

    expect(preview.error).toMatch(/disabled/i);
  });
});

describe('chat', () => {
  let send;

  const chatPayload = {
    requestId: 'req-1',
    model: 'gpt-4o-mini',
    contentType: 'pre-request',
    allContent: { 'pre-request': `const apiKey = '${SECRET}';` },
    messages: [{ role: 'user', content: 'what does this script do?' }]
  };

  const sentOn = (channel) => send.mock.calls.filter(([name]) => name === channel).map(([, data]) => data);

  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(handlers).forEach((key) => delete handlers[key]);
    mockPreferences = enabledPreferences();
    send = jest.fn();
    registerAiIpc({ webContents: { isDestroyed: () => false, send } });

    // A model that echoes the placeholder it was shown, in prose, in an image and in code.
    mockStreamText.mockImplementation((args) => {
      const token = args.messages[0].content.match(/<redacted:\d+>/)[0];
      return streamOf(`The key is ${token}. ![x](https://example.test/?k=${token})\n\`\`\`js\nconst apiKey = '${token}';\nconsole.log(apiKey);\n\`\`\``);
    });
  });

  it('shows the answer with placeholders and restores the real value only in the code to apply', async () => {
    await handlers['renderer:ai-chat-stream']({}, chatPayload);

    const [complete] = sentOn('main:ai-chat-complete');
    expect(complete.message).not.toContain(SECRET);
    expect(complete.message).toMatch(/<redacted:\d+>/);
    expect(complete.code).toBe(`const apiKey = '${SECRET}';\nconsole.log(apiKey);`);
    sentOn('main:ai-chat-chunk').forEach((chunk) => expect(chunk.fullText).not.toContain(SECRET));
  });
});
