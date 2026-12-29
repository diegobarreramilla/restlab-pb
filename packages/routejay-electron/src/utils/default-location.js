const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const { t } = require('../i18n');
const { isPortable } = require('./user-data-path');

const ROUTEJAY_DIR_NAME = 'routejay';

/**
 * Returns the default location where new workspaces and collections are stored.
 * Checks ~/Documents/routejay if available, otherwise falls back to the app's data directory. A portable copy keeps
 * them in its own data folder, so nothing is written to the computer it runs on.
 */
function resolveDefaultLocation() {
  const defaultPaths = isPortable()
    ? [path.join(app.getPath('userData'), 'collections')]
    : [path.join(app.getPath('documents'), ROUTEJAY_DIR_NAME), app.getPath('userData')];

  for (const dirPath of defaultPaths) {
    try {
      fs.mkdirSync(dirPath, { recursive: true });
      return dirPath;
    } catch (error) {
      console.warn(`Failed to create directory at ${dirPath}:`, error.message);
    }
  }

  throw new Error(t('ERRORS.FAILED_TO_CREATE_DEFAULT_LOCATION'));
}

module.exports = { resolveDefaultLocation };
