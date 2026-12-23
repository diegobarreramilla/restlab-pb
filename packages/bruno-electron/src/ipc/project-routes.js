const fs = require('fs');
const chokidar = require('chokidar');
const jsyaml = require('js-yaml');
const { app, ipcMain, dialog, BrowserWindow } = require('electron');
const { readProjectRoutes } = require('../services/project-routes');
const { createProjectLinksStore } = require('../services/project-routes/links');
const { lastCommitsOf } = require('../services/project-routes/last-commit');
const { isRelevantPath, SKIPPED_DIRECTORIES } = require('../services/project-routes/scan');
const { t } = require('../i18n');

const REREAD_DELAY_MS = 400;

/**
 * Gives each collection the routes of the backend project the user linked it to. The project is read when
 * it is first asked for and again when one of its relevant files changes, so a route written in the code
 * shows up without doing anything in the app.
 */
/**
 * The newest commit of each route file the window asks about, in the project linked to the collection: the
 * window names files of the project, never the project itself.
 */
const findRouteCommits = async (links, request) => {
  const { collectionPath, files } = request || {};
  const projectPath = typeof collectionPath === 'string' ? links.get(collectionPath) : null;
  return projectPath ? lastCommitsOf(projectPath, files) : {};
};

const registerProjectRoutesIpc = () => {
  const links = createProjectLinksStore(app.getPath('userData'));
  // collection path -> { projectPath, result: Promise, watcher }
  const open = new Map();

  const announce = (collectionPath) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send('main:project-routes-changed', { collectionPath });
    }
  };

  const close = (collectionPath) => {
    open.get(collectionPath)?.watcher.close();
    open.delete(collectionPath);
  };

  const watch = (collectionPath, projectPath) => {
    let timer = null;
    const watcher = chokidar.watch(projectPath, {
      ignoreInitial: true,
      ignored: (candidate) => candidate.split(/[\\/]/).some((part) => SKIPPED_DIRECTORIES.has(part)),
      depth: 12
    });
    watcher.on('all', (event, changedPath) => {
      if (!isRelevantPath(changedPath)) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const entry = open.get(collectionPath);
        if (!entry) return;
        entry.result = readProjectRoutes(projectPath);
        announce(collectionPath);
      }, REREAD_DELAY_MS);
    });
    watcher.on('error', () => {});
    return watcher;
  };

  const routesOf = (collectionPath) => {
    const projectPath = links.get(collectionPath);
    if (!projectPath) {
      close(collectionPath);
      return null;
    }
    const entry = open.get(collectionPath);
    if (entry?.projectPath === projectPath) return entry.result;

    close(collectionPath);
    const result = readProjectRoutes(projectPath);
    open.set(collectionPath, { projectPath, result, watcher: watch(collectionPath, projectPath) });
    return result;
  };

  ipcMain.handle('renderer:project-routes:get', async (event, { collectionPath }) => {
    return (await routesOf(collectionPath)) || { projectPath: null };
  });

  ipcMain.handle('renderer:project-routes:last-commits', (event, request) => findRouteCommits(links, request));

  ipcMain.handle('renderer:project-routes:link', async (event, { collectionPath, projectPath }) => {
    links.set(collectionPath, projectPath || null);
    close(collectionPath);
    announce(collectionPath);
  });

  ipcMain.handle('renderer:project-routes:export', async (event, { collectionPath }) => {
    const result = await routesOf(collectionPath);
    if (!result?.spec) return { canceled: true };

    const { canceled, filePath } = await dialog.showSaveDialog(BrowserWindow.fromWebContents(event.sender), {
      title: t('DIALOG.SAVE_OPENAPI_FILE'),
      defaultPath: 'openapi.yaml',
      filters: [{ name: 'OpenAPI', extensions: ['yaml', 'yml', 'json'] }]
    });
    if (canceled || !filePath) return { canceled: true };

    const content = /\.json$/i.test(filePath) ? JSON.stringify(result.spec, null, 2) : jsyaml.dump(result.spec, { lineWidth: -1 });
    fs.writeFileSync(filePath, content);
    return { filePath };
  });

  app.on('before-quit', () => [...open.keys()].forEach(close));
};

module.exports = registerProjectRoutesIpc;
module.exports.findRouteCommits = findRouteCommits;
