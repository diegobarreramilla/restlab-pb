const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * The description each linked project's server published when the user last read it, one file per collection in the
 * app data folder. It belongs to the project it was read for: for any other, there is none.
 */

const DIRECTORY_NAME = 'project-descriptions';

const createServedDescriptionsStore = (directory) => {
  const fileOf = (collectionPath) => path.join(directory, DIRECTORY_NAME, `${crypto.createHash('sha1').update(collectionPath).digest('hex')}.json`);

  const get = (collectionPath, projectPath) => {
    try {
      const served = JSON.parse(fs.readFileSync(fileOf(collectionPath), 'utf8'));
      const isWhole = served.projectPath === projectPath && typeof served.url === 'string' && served.spec?.paths && Array.isArray(served.codeRoutes);
      return isWhole ? served : null;
    } catch (error) {
      return null;
    }
  };

  const set = (collectionPath, served) => {
    const filePath = fileOf(collectionPath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temporaryPath = `${filePath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(served));
    fs.renameSync(temporaryPath, filePath);
  };

  const remove = (collectionPath) => fs.rmSync(fileOf(collectionPath), { force: true, maxRetries: 3, retryDelay: 50 });

  return { get, set, remove };
};

module.exports = { createServedDescriptionsStore };
