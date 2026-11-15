const fs = require('fs');
const path = require('path');

/**
 * Which project folder each collection reads its routes from. It is kept in the app data folder and not
 * in the collection, because the path only makes sense on this machine.
 */

const FILE_NAME = 'project-links.json';

const createProjectLinksStore = (directory) => {
  const filePath = path.join(directory, FILE_NAME);

  const readAll = () => {
    try {
      const { links } = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      return links && typeof links === 'object' && !Array.isArray(links) ? links : {};
    } catch (error) {
      return {};
    }
  };

  const get = (collectionPath) => {
    const projectPath = readAll()[collectionPath];
    return typeof projectPath === 'string' && path.isAbsolute(projectPath) ? projectPath : null;
  };

  const set = (collectionPath, projectPath) => {
    const links = readAll();
    if (projectPath) links[collectionPath] = projectPath;
    else delete links[collectionPath];

    const temporaryPath = `${filePath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify({ links }, null, 2));
    fs.renameSync(temporaryPath, filePath);
  };

  return { get, set };
};

module.exports = { createProjectLinksStore };
