jest.mock('electron', () => ({ app: { getPath: () => '/tmp', on: jest.fn() }, BrowserWindow: {}, dialog: {}, ipcMain: { handle: jest.fn() } }));
jest.mock('../../src/services/project-routes/last-commit', () => ({ lastCommitsOf: jest.fn(async (projectPath, files) => ({ projectPath, files })) }));
jest.mock('../../src/ipc/openapi-discovery', () => ({ discoverOpenApiSpec: jest.fn() }));

const { findRouteCommits } = require('../../src/ipc/project-routes');

describe('renderer:project-routes:last-commits', () => {
  const links = { get: (collectionPath) => (collectionPath === '/collections/shop' ? '/code/shop' : null) };

  it('reads the files in the project linked to the collection, never a path the window names', async () => {
    await expect(findRouteCommits(links, { collectionPath: '/collections/shop', files: ['src/a.js'] })).resolves.toEqual({ projectPath: '/code/shop', files: ['src/a.js'] });
  });

  it('gives nothing for a collection with no project, or a request with nothing in it', async () => {
    await expect(findRouteCommits(links, { collectionPath: '/collections/other', files: ['a.js'] })).resolves.toEqual({});
    await expect(findRouteCommits(links, null)).resolves.toEqual({});
    await expect(findRouteCommits(links, { collectionPath: 42 })).resolves.toEqual({});
  });
});
