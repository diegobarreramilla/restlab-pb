const fs = require('fs');
const os = require('os');
const path = require('path');

jest.mock('electron', () => ({ app: { getPath: () => '/tmp', on: jest.fn() }, BrowserWindow: {}, dialog: {}, ipcMain: { handle: jest.fn() } }));
jest.mock('../../src/ipc/openapi-discovery', () => ({ discoverOpenApiSpec: jest.fn() }));

const { discoverOpenApiSpec } = require('../../src/ipc/openapi-discovery');
const { readServedDescription } = require('../../src/ipc/project-routes');
const { closeProjectReader } = require('../../src/services/project-routes/reader');
const { createServedDescriptionsStore } = require('../../src/services/project-routes/served-descriptions');

describe('renderer:project-routes:read-server', () => {
  afterAll(closeProjectReader);

  let root;
  let project;
  let descriptions;
  const links = { get: (collectionPath) => (collectionPath === '/collections/shop' ? project : null) };
  const spec = { openapi: '3.0.0', paths: { '/users': { get: {} } } };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'served-description-'));
    project = path.join(root, 'shop');
    fs.mkdirSync(project);
    fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ dependencies: { express: '4' } }));
    fs.writeFileSync(path.join(project, 'app.js'), `const express = require('express');\nconst app = express();\napp.get('/users', list);\n`);
    descriptions = createServedDescriptionsStore(root);
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 }));

  it('keeps the description with the routes the code has, for that project only', async () => {
    discoverOpenApiSpec.mockResolvedValue({ spec, url: 'http://localhost:3000/openapi.json' });
    await expect(readServedDescription(links, descriptions, { collectionPath: '/collections/shop', collectionUid: 'c1', baseUrl: 'http://localhost:3000' })).resolves.toEqual({ url: 'http://localhost:3000/openapi.json' });
    expect(discoverOpenApiSpec).toHaveBeenCalledWith({ baseUrl: 'http://localhost:3000', collectionUid: 'c1', collectionPath: '/collections/shop' });
    expect(descriptions.get('/collections/shop', project)).toMatchObject({ spec, codeRoutes: [{ method: 'get', path: '/users' }] });
    expect(descriptions.get('/collections/shop', '/code/other')).toBeNull();
    expect(descriptions.get('/collections/other', project)).toBeNull();

    descriptions.remove('/collections/shop');
    descriptions.remove('/collections/shop');
    expect(descriptions.get('/collections/shop', project)).toBeNull();
  });

  it('keeps the last one when the server does not answer', async () => {
    descriptions.set('/collections/shop', { projectPath: project, url: 'http://localhost:3000/openapi.json', readAt: 1, spec, codeRoutes: [] });
    discoverOpenApiSpec.mockResolvedValue({ error: 'unreachable' });
    await expect(readServedDescription(links, descriptions, { collectionPath: '/collections/shop', baseUrl: 'http://localhost:3000' })).resolves.toEqual({ error: 'unreachable' });
    expect(descriptions.get('/collections/shop', project).readAt).toBe(1);
  });

  it('asks no server for a collection with no project, or with no address', async () => {
    discoverOpenApiSpec.mockClear();
    await expect(readServedDescription(links, descriptions, { collectionPath: '/collections/other', baseUrl: 'http://localhost' })).resolves.toEqual({ error: 'invalid-url' });
    await expect(readServedDescription(links, descriptions, undefined)).resolves.toEqual({ error: 'invalid-url' });
    expect(discoverOpenApiSpec).not.toHaveBeenCalled();
  });
});
