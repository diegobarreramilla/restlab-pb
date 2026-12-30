const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const { builder, handler, resolveLocalWsdlSchemaRef } = require('../../src/commands/import');

// Mirrors routejay-electron/tests/ipc/wsdl.test.js
describe('resolveLocalWsdlSchemaRef', () => {
  let dir;
  let wsdlPath;
  let commonPath;

  beforeAll(() => {
    dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-cli-wsdl-')));
    fs.mkdirSync(path.join(dir, 'wsdl'));
    fs.mkdirSync(path.join(dir, 'schema'));
    wsdlPath = path.join(dir, 'wsdl', 'Service.wsdl');
    commonPath = path.join(dir, 'schema', 'Common.xsd');
    fs.writeFileSync(wsdlPath, '<definitions/>');
    fs.writeFileSync(commonPath, '<schema/>');
    fs.writeFileSync(path.join(dir, 'secret.txt'), 'SECRET');
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  it('joins a ref against an absolute path base and against a file:// base', async () => {
    const firstHop = await resolveLocalWsdlSchemaRef(wsdlPath, '../schema/Common.xsd');

    expect(firstHop.text).toBe('<schema/>');
    expect(firstHop.uri).toBe(pathToFileURL(commonPath).href);
    expect(firstHop.key).toBe(pathToFileURL(commonPath).href);

    const secondHop = await resolveLocalWsdlSchemaRef(firstHop.uri, '../wsdl/Service.wsdl');

    expect(secondHop.text).toBe('<definitions/>');
    expect(secondHop.uri).toBe(pathToFileURL(wsdlPath).href);
    expect(secondHop.key).toBe(pathToFileURL(wsdlPath).href);
  });

  it('refuses a ref pointing at a non-schema file', async () => {
    await expect(resolveLocalWsdlSchemaRef(wsdlPath, '../secret.txt')).rejects.toThrow(
      /must point at a .xsd\/.wsdl file/
    );
  });

  it('rejects a non-string base uri', async () => {
    await expect(resolveLocalWsdlSchemaRef(undefined, '../schema/Common.xsd')).rejects.toThrow(
      /Invalid base URI/
    );
  });

  it('rejects a non-string schema reference', async () => {
    await expect(resolveLocalWsdlSchemaRef(wsdlPath, undefined)).rejects.toThrow(/Invalid schema reference/);
  });
});

const registeredOptions = () => {
  const options = {};
  const yargs = {
    positional: () => yargs,
    example: () => yargs,
    option: (name, config) => {
      options[name] = config;
      return yargs;
    }
  };
  builder(yargs);
  return options;
};

describe('import openapi', () => {
  const ordersSpec = {
    openapi: '3.0.3',
    info: { title: 'Orders', version: '1.0' },
    servers: [{ url: 'https://example.com' }],
    security: [{ bearerAuth: [] }],
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
    paths: { '/orders': { get: { security: [{ bearerAuth: [] }], responses: { 200: { description: 'OK' } } } } }
  };
  const swaggerOrdersSpec = {
    swagger: '2.0',
    info: { title: 'Orders', version: '1.0' },
    host: 'example.com',
    securityDefinitions: { basicAuth: { type: 'basic' } },
    security: [{ basicAuth: [] }],
    paths: { '/orders': { get: { security: [{ basicAuth: [] }], responses: { 200: { description: 'OK' } } } } }
  };
  const petsSpec = {
    openapi: '3.0.3',
    info: { title: 'Pets', version: '1.0' },
    servers: [{ url: 'https://example.com' }],
    paths: {
      '/pets/{petId}': {
        get: { summary: 'Find pet by ID', operationId: 'getPetById', description: 'Returns a single pet.', responses: { 200: { description: 'OK' } } }
      },
      '/pets': {
        get: { responses: { 200: { description: 'OK' } } }
      }
    }
  };
  let dir;
  let importCount = 0;

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-cli-import-openapi-'));
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`process.exit(${code})`);
    });
  });

  afterAll(() => {
    jest.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const importOpenApi = async (spec, flags) => {
    importCount += 1;
    const source = path.join(dir, `spec-${importCount}.json`);
    const outputFile = path.join(dir, `collection-${importCount}.json`);
    fs.writeFileSync(source, JSON.stringify(spec));
    await handler({ type: 'openapi', source, outputFile, collectionFormat: 'opencollection', groupBy: 'tags', insecure: false, ...flags });
    return JSON.parse(fs.readFileSync(outputFile, 'utf8'));
  };

  describe('import report', () => {
    it('prints what could not be carried over, like the Postman import', async () => {
      console.log.mockClear();
      await importOpenApi({
        ...petsSpec,
        servers: [{ url: '/api/v3' }],
        paths: { '/pets': { post: { requestBody: { content: { 'application/json': { schema: { type: 'object' } }, 'application/xml': { schema: { type: 'object' } } } }, responses: { 200: { description: 'OK' } } } } }
      });
      const printed = console.log.mock.calls.map((call) => String(call[0])).join('\n');

      expect(printed).toContain('(1 of 1 items imported)');
      expect(printed).toContain('"/api/v3" is relative');
      expect(printed).toContain('Body accepted as application/json, application/xml; imported as application/json');
    });
  });

  describe('--auth-placement', () => {
    it('registers the flag with request and collection, request by default', () => {
      expect(registeredOptions()['auth-placement']).toMatchObject({ type: 'string', choices: ['request', 'collection'], default: 'request' });
    });

    it('puts the security scheme on the collection and lets the request inherit it', async () => {
      const collection = await importOpenApi(ordersSpec, { authPlacement: 'collection' });

      expect(collection.root.request.auth.mode).toBe('bearer');
      expect(collection.items[0].request.auth.mode).toBe('inherit');
    });

    it('keeps the auth on the request with request placement', async () => {
      const collection = await importOpenApi(ordersSpec, { authPlacement: 'request' });

      expect(collection.items[0].request.auth.mode).toBe('bearer');
    });

    it('applies the flag to Swagger 2.0 specs', async () => {
      const collection = await importOpenApi(swaggerOrdersSpec, { authPlacement: 'collection' });

      expect(collection.root.request.auth.mode).toBe('basic');
      expect(collection.items[0].request.auth.mode).toBe('inherit');
    });
  });

  describe('--request-name-source', () => {
    it('registers the flag with the four sources and summary as the default', () => {
      expect(registeredOptions()['request-name-source']).toMatchObject({
        type: 'string',
        choices: ['summary', 'operationId', 'description', 'path'],
        default: 'summary'
      });
    });

    it.each([
      ['summary', ['Find pet by ID', 'GET /pets']],
      ['operationId', ['getPetById', 'GET /pets']],
      ['description', ['Returns a single pet', 'GET /pets']],
      ['path', ['GET /pets/{petId}', 'GET /pets']]
    ])('names requests from %s, falling back to method and path', async (requestNameSource, names) => {
      const collection = await importOpenApi(petsSpec, { requestNameSource });

      expect(collection.items.map((item) => item.name)).toEqual(names);
    });
  });
});

describe('import --output', () => {
  const spec = {
    openapi: '3.0.3',
    info: { title: 'Orders', version: '1.0' },
    paths: { '/orders': { get: { summary: 'List orders', responses: { 200: { description: 'OK' } } } } }
  };
  let dir;
  let source;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-cli-import-output-'));
    source = path.join(dir, 'spec.json');
    fs.writeFileSync(source, JSON.stringify(spec));
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`process.exit(${code})`);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const importTo = (output, flags = {}) => handler({
    type: 'openapi', source, output, groupBy: 'tags', insecure: false, ...flags
  });

  const lastError = () => console.error.mock.calls.at(-1)[0];

  it('writes into a subdirectory named after the collection when --output does not exist yet', async () => {
    const output = path.join(dir, 'collections');

    await importTo(output);

    expect(fs.readdirSync(output)).toEqual(['Orders']);
    expect(fs.existsSync(path.join(output, 'Orders', 'opencollection.yml'))).toBe(true);
  });

  it('writes into the same subdirectory when --output is an existing empty directory', async () => {
    const output = path.join(dir, 'collections');
    fs.mkdirSync(output);

    await importTo(output);

    expect(fs.existsSync(path.join(output, 'Orders', 'opencollection.yml'))).toBe(true);
  });

  it.each([
    ['a new', false],
    ['an existing', true]
  ])('names the subdirectory after --collection-name for %s --output', async (_, outputExists) => {
    const output = path.join(dir, 'collections');
    if (outputExists) {
      fs.mkdirSync(output);
    }

    await importTo(output, { collectionName: 'My API' });

    expect(fs.readdirSync(output)).toEqual(['My API']);
    expect(fs.readFileSync(path.join(output, 'My API', 'opencollection.yml'), 'utf8')).toContain('My API');
  });

  it('writes into an existing empty collection directory', async () => {
    fs.mkdirSync(path.join(dir, 'Orders'));

    await importTo(dir);

    expect(fs.existsSync(path.join(dir, 'Orders', 'opencollection.yml'))).toBe(true);
  });

  it('refuses a collection directory that is not empty', async () => {
    fs.mkdirSync(path.join(dir, 'Orders'));
    fs.writeFileSync(path.join(dir, 'Orders', 'keep.txt'), 'keep');

    await expect(importTo(dir)).rejects.toThrow('process.exit(1)');

    expect(lastError()).toContain(`Output directory is not empty: ${path.join(dir, 'Orders')}`);
    expect(fs.readdirSync(path.join(dir, 'Orders'))).toEqual(['keep.txt']);
  });

  it('refuses an --output whose parent does not exist', async () => {
    await expect(importTo(path.join(dir, 'missing', 'collections'))).rejects.toThrow('process.exit(1)');

    expect(lastError()).toContain(`Parent directory does not exist: ${path.join(dir, 'missing')}`);
    expect(fs.existsSync(path.join(dir, 'missing'))).toBe(false);
  });

  it('refuses an --output that is a file', async () => {
    await expect(importTo(source)).rejects.toThrow('process.exit(1)');

    expect(lastError()).toContain(`Output path is not a directory: ${source}`);
  });

  it('refuses a --collection-name that is not a valid folder name', async () => {
    await expect(importTo(dir, { collectionName: '   ' })).rejects.toThrow('process.exit(1)');

    expect(lastError()).toContain('Invalid collection name');
  });
});

describe('import har', () => {
  let dir;

  beforeEach(() => {
    dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-cli-har-')));
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`process.exit(${code})`);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const recording = path.resolve(__dirname, '../../../../tests/import/har/fixtures/chrome.har');

  it.each(['bru', 'opencollection'])('writes a recording as %s without its credentials and says which are missing', async (collectionFormat) => {
    await handler({ type: 'har', source: recording, output: dir, collectionFormat });

    const saved = fs.readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => fs.readFileSync(path.join(entry.parentPath, entry.name), 'utf8'))
      .join('\n');
    expect(saved).toContain('{{baseUrl}}/orders?page=1');
    expect(saved).not.toMatch(/recorded-(session|password)/);
    expect(console.log.mock.calls.flat().join('\n')).toMatch(/password, token, cookie/);
  });

  it('only reads a recording from a file', async () => {
    await expect(handler({ type: 'har', source: 'https://example.com/a.har', output: dir })).rejects.toThrow('process.exit(1)');
  });
});

describe('import insomnia', () => {
  let dir;

  beforeEach(() => {
    dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'routejay-cli-insomnia-')));
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(process, 'exit').mockImplementation((code) => {
      throw new Error(`process.exit(${code})`);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  });

  const fixture = (name) => path.resolve(__dirname, '../../../../tests/import/insomnia/fixtures', name);
  const savedFiles = () => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));

  it.each([
    ['insomnia-v4-with-envs.json', 'bru'],
    ['insomnia-v5-with-envs.yaml', 'bru'],
    ['insomnia-v5-with-envs.yaml', 'opencollection']
  ])('writes %s as %s, with its environments', async (name, collectionFormat) => {
    await handler({ type: 'insomnia', source: fixture(name), output: dir, collectionName: 'Shop', collectionFormat });

    const extension = collectionFormat === 'bru' ? '.bru' : '.yml';
    const files = savedFiles();
    expect(files.every((file) => file.startsWith('Shop/'))).toBe(true);
    expect(files.some((file) => file.startsWith('Shop/environments/') && file.endsWith(extension))).toBe(true);
    expect(files.some((file) => !file.startsWith('Shop/environments/') && /\.(bru|yml)$/.test(file) && !/(collection|opencollection|folder)\./.test(file))).toBe(true);
  });

  it.each(['insomnia-v5-invalid-missing-collection.yaml', 'insomnia-malformed.json'])('refuses %s and writes nothing', async (name) => {
    await expect(handler({ type: 'insomnia', source: fixture(name), output: dir })).rejects.toThrow('process.exit(1)');

    expect(savedFiles()).toEqual([]);
  });

  it('says how to export when the file belongs to another tool', async () => {
    const source = path.join(dir, 'postman.json');
    fs.writeFileSync(source, JSON.stringify({ info: { name: 'Postman' }, item: [] }));

    await expect(handler({ type: 'insomnia', source, output: dir })).rejects.toThrow('process.exit(1)');
    expect(console.error.mock.calls.flat().join('\n')).toContain('Not an Insomnia collection');
  });

  it('keeps a date as the text that was written', async () => {
    await handler({ type: 'insomnia', source: fixture('insomnia-v5-dates.yaml'), output: dir });

    const saved = savedFiles().map((file) => fs.readFileSync(path.join(dir, file), 'utf8')).join('\n');
    expect(saved).toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(saved).not.toMatch(/\[object |T00:00:00\.000Z|GMT/);
  });
});
