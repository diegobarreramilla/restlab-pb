const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');
const jsyaml = require('js-yaml');
const { app, ipcMain, dialog, BrowserWindow } = require('electron');
const { listCodeRoutes, withServedDescription, isRelevantPath, SKIPPED_DIRECTORIES } = require('@usebruno/io');
const { readProjectRoutes, inspectProject, closeProjectReader } = require('../services/project-routes/reader');
const { createProjectLinksStore } = require('../services/project-routes/links');
const { createServedDescriptionsStore } = require('../services/project-routes/served-descriptions');
const { lastCommitsOf } = require('../services/project-routes/last-commit');
const { discoverOpenApiSpec } = require('./openapi-discovery');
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

/** What there is to connect in the folder the user has just chosen. Nothing is linked or kept. */
const inspectChosenFolder = (request) => {
  const { projectPath } = request || {};
  if (typeof projectPath !== 'string' || !path.isAbsolute(projectPath)) throw new Error(t('ERRORS.INVALID_PROJECT_FOLDER'));
  return inspectProject(projectPath);
};

/**
 * Asks the server the user names for its description and keeps it beside the routes its code has at that moment.
 * Resolves to `{ url }`, or `{ error }` with nothing kept or lost.
 */
const readServedDescription = async (links, descriptions, request) => {
  const { collectionPath, collectionUid, baseUrl } = request || {};
  const projectPath = typeof collectionPath === 'string' ? links.get(collectionPath) : null;
  if (!projectPath || typeof baseUrl !== 'string') return { error: 'invalid-url' };

  const { spec, url, error } = await discoverOpenApiSpec({ baseUrl, collectionUid, collectionPath });
  if (error) return { error };

  const { source, spec: codeSpec } = await readProjectRoutes(projectPath);
  descriptions.set(collectionPath, { projectPath, url, readAt: Date.now(), spec, codeRoutes: source === 'code' ? listCodeRoutes(codeSpec) : [] });
  return { url };
};

const registerProjectRoutesIpc = () => {
  const links = createProjectLinksStore(app.getPath('userData'));
  const descriptions = createServedDescriptionsStore(app.getPath('userData'));
  // collection path -> { projectPath, result: Promise, watcher }
  const open = new Map();

  const announce = (collectionPath) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send('main:project-routes-changed', { collectionPath });
    }
  };

  const read = (collectionPath, projectPath) => {
    const result = readProjectRoutes(projectPath).then((project) => withServedDescription(project, descriptions.get(collectionPath, projectPath)));
    // Nobody may be waiting for it when it fails: whoever asks later gets the error.
    result.catch(() => {});
    return result;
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
        entry.result = read(collectionPath, projectPath);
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
    const result = read(collectionPath, projectPath);
    open.set(collectionPath, { projectPath, result, watcher: watch(collectionPath, projectPath) });
    return result;
  };

  ipcMain.handle('renderer:project-routes:get', async (event, { collectionPath }) => {
    return (await routesOf(collectionPath)) || { projectPath: null };
  });

  ipcMain.handle('renderer:project-routes:inspect', (event, request) => inspectChosenFolder(request));

  ipcMain.handle('renderer:project-routes:last-commits', (event, request) => findRouteCommits(links, request));

  ipcMain.handle('renderer:project-routes:link', async (event, { collectionPath, projectPath }) => {
    links.set(collectionPath, projectPath || null);
    if (!projectPath) descriptions.remove(collectionPath);
    close(collectionPath);
    announce(collectionPath);
  });

  ipcMain.handle('renderer:project-routes:read-server', async (event, request) => {
    const answer = await readServedDescription(links, descriptions, request);
    if (answer.error) return answer;
    close(request.collectionPath);
    announce(request.collectionPath);
    return answer;
  });

  ipcMain.handle('renderer:project-routes:forget-server', async (event, { collectionPath }) => {
    descriptions.remove(collectionPath);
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

  app.on('before-quit', () => {
    [...open.keys()].forEach(close);
    closeProjectReader();
  });
};

module.exports = registerProjectRoutesIpc;
module.exports.inspectChosenFolder = inspectChosenFolder;
module.exports.findRouteCommits = findRouteCommits;
module.exports.readServedDescription = readServedDescription;
