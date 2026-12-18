const fs = require('fs');
const path = require('path');
const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const git = require('../utils/git');
const { getHistory } = require('../utils/git-collection');
const { buildAgentReport, parseLocation } = require('../services/agent-report');
const { createProjectLinksStore } = require('../services/project-routes/links');
const { getPreferences } = require('../store/preferences');

const MAX_SAVED_CHARS = 2 * 1024 * 1024;
const MAX_VARIABLES = 2000;

const isInside = (root, candidate) => {
  const relative = path.relative(root, candidate);
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative);
};

/**
 * The newest commit that touched a file of the linked project, or null. A repository whose configuration
 * would run commands is not read until the user trusts it in the Git tab (`getHistory` refuses it).
 */
const lastCommitOf = async (projectPath, file) => {
  const absolutePath = path.resolve(projectPath, file);
  if (!isInside(projectPath, absolutePath)) return null;
  const gitRootPath = git.getCollectionGitRootPath(projectPath);
  if (!gitRootPath) return null;
  const repositoryPath = path.relative(gitRootPath, absolutePath).split(path.sep).join('/');
  const [commit] = await getHistory(projectPath, { filePath: repositoryPath });
  return commit || null;
};

// Names Windows keeps for devices, with or without an extension; the save dialog refuses them.
const WINDOWS_RESERVED_NAME = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;

// From the request's name: only letters, digits, dots and dashes, so it cannot point the dialog elsewhere.
const safeFileName = (requestName) => {
  const cleaned = String(requestName || '').replace(/[^\w.-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '').slice(0, 80);
  if (!cleaned) return 'request.md';
  return WINDOWS_RESERVED_NAME.test(cleaned.split('.')[0]) ? `request-${cleaned}.md` : `${cleaned}.md`;
};

const variablesOf = (variables) => (Array.isArray(variables)
  ? variables.filter((variable) => variable && typeof variable.name === 'string' && typeof variable.value === 'string').slice(0, MAX_VARIABLES)
  : []);

const createAgentReportHandlers = ({ projectLinks, getSecurity = () => null, findLastCommit = lastCommitOf, chooseSavePath, writeFile = fs.promises.writeFile }) => ({
  build: async ({ collectionPath, input, variables } = {}) => {
    if (typeof collectionPath !== 'string' || !collectionPath) throw new Error('A collection path is required');
    if (!input || typeof input !== 'object') throw new Error('Nothing to describe');

    const projectPath = projectLinks.get(collectionPath);
    const location = parseLocation(input.route?.location);
    const lastCommit = projectPath && location ? await findLastCommit(projectPath, location.file).catch(() => null) : null;
    return buildAgentReport(input, { lastCommit, security: getSecurity(), variables: variablesOf(variables) });
  },
  save: async ({ text, requestName } = {}, window) => {
    if (typeof text !== 'string' || !text || text.length > MAX_SAVED_CHARS) throw new Error('Nothing to save');
    const filePath = await chooseSavePath(window, safeFileName(requestName));
    if (!filePath) return { saved: false };
    await writeFile(filePath, text, 'utf8');
    return { saved: true };
  }
});

/**
 * «Copy for agent»: builds, redacted, what a coding agent needs to look at a request, and saves it to a
 * file the user picks. Nothing is sent anywhere; the user pastes or attaches it themselves.
 */
const registerAgentReportIpc = () => {
  const handlers = createAgentReportHandlers({
    projectLinks: createProjectLinksStore(app.getPath('userData')),
    getSecurity: () => getPreferences().ai?.security || null,
    chooseSavePath: async (window, defaultName) => {
      const { canceled, filePath } = await dialog.showSaveDialog(window, {
        defaultPath: defaultName,
        filters: [{ name: 'Markdown', extensions: ['md'] }]
      });
      return canceled ? null : filePath || null;
    }
  });

  ipcMain.handle('renderer:agent-report:build', (event, params) => handlers.build(params));
  ipcMain.handle('renderer:agent-report:save', (event, params) => handlers.save(params, BrowserWindow.fromWebContents(event.sender)));
};

module.exports = registerAgentReportIpc;
module.exports.createAgentReportHandlers = createAgentReportHandlers;
module.exports.lastCommitOf = lastCommitOf;
