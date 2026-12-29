const fs = require('node:fs');
const path = require('node:path');
const { ipcMain } = require('electron');
const { sanitizeName, createDirectory, writeFile, safeWriteFileSync, getCollectionStats } = require('./filesystem');
const { generateUidBasedOnHash, stringifyJson } = require('./common');
const { stringifyRequestViaWorker, stringifyCollection, stringifyEnvironment, stringifyFolder, DEFAULT_COLLECTION_FORMAT } = require('@routejay/filestore');
const { transformProxyConfig } = require('@routejay/requests/dist/cjs');
const { t } = require('../i18n');

/**
 * Recursively find a unique folder name by appending incremental numbers
 */
async function findUniqueFolderName(baseName, collectionLocation, counter = 0) {
  const folderName = counter === 0 ? baseName : `${baseName} - ${counter}`;
  const collectionPath = path.join(collectionLocation, sanitizeName(folderName));

  if (fs.existsSync(collectionPath)) {
    return findUniqueFolderName(baseName, collectionLocation, counter + 1);
  }

  return folderName;
}

/**
 * Import a collection - shared logic used by both IPC handler and onboarding service
 * @param {Object} options - Optional settings
 * @param {boolean} options.skipOpenEvent - If true, don't send main:collection-opened event (caller will handle it)
 */
async function importCollection(collection, collectionLocation, mainWindow, uniqueFolderName = null, format = DEFAULT_COLLECTION_FORMAT, options = {}) {
  // Use provided unique folder name or use collection name
  let folderName = uniqueFolderName ? sanitizeName(uniqueFolderName) : sanitizeName(collection.name);
  let collectionPath = path.join(collectionLocation, folderName);

  if (fs.existsSync(collectionPath)) {
    throw new Error(t('ERRORS.COLLECTION_ALREADY_EXISTS', { collectionPath }));
  }

  // Recursive function to parse the collection items and create files/folders
  const parseCollectionItems = async (items = [], currentPath) => {
    for (const item of items) {
      if (['http-request', 'graphql-request', 'grpc-request'].includes(item.type)) {
        let sanitizedFilename = sanitizeName(item.filename || `${item.name}.${format}`);
        const content = await stringifyRequestViaWorker(item, { format });
        const filePath = path.join(currentPath, sanitizedFilename);
        safeWriteFileSync(filePath, content);
      }
      if (item.type === 'folder') {
        let sanitizedFolderName = sanitizeName(item.filename || item.name);
        const folderPath = path.join(currentPath, sanitizedFolderName);
        fs.mkdirSync(folderPath);

        if (item.root?.meta?.name) {
          const folderFilePath = path.join(folderPath, `folder.${format}`);
          item.root.meta.seq = item.seq;
          const folderContent = await stringifyFolder(item.root, { format });
          safeWriteFileSync(folderFilePath, folderContent);
        }

        if (item.items && item.items.length) {
          await parseCollectionItems(item.items, folderPath);
        }
      }
      // Handle items of type 'js'
      if (item.type === 'js') {
        let sanitizedFilename = sanitizeName(item.filename || `${item.name}.js`);
        const filePath = path.join(currentPath, sanitizedFilename);
        safeWriteFileSync(filePath, item.fileContent);
      }
    }
  };

  const parseEnvironments = async (environments = [], collectionPath) => {
    const envDirPath = path.join(collectionPath, 'environments');
    if (!fs.existsSync(envDirPath)) {
      fs.mkdirSync(envDirPath);
    }

    for (const env of environments) {
      const content = await stringifyEnvironment(env, { format });
      let sanitizedEnvFilename = sanitizeName(`${env.name}.${format}`);
      const filePath = path.join(envDirPath, sanitizedEnvFilename);
      safeWriteFileSync(filePath, content);
    }
  };

  const getRoutejayJsonConfig = (collection) => {
    let routejayConfig = collection.routejayConfig;

    if (!routejayConfig) {
      routejayConfig = {
        name: collection.name,
        type: 'collection',
        ignore: ['node_modules', '.git']
      };
    }

    if (routejayConfig.proxy) {
      routejayConfig.proxy = transformProxyConfig(routejayConfig.proxy);
    }

    return routejayConfig;
  };

  await createDirectory(collectionPath);

  const uid = generateUidBasedOnHash(collectionPath);
  let routejayConfig = getRoutejayJsonConfig(collection);

  if (format === 'yml') {
    routejayConfig.opencollection = '1.0.0';
    const collectionContent = await stringifyCollection(collection.root, routejayConfig, { format });
    await writeFile(path.join(collectionPath, 'opencollection.yml'), collectionContent);
  } else if (format === 'bru') {
    const bruJsonConfig = { ...routejayConfig, version: '1' };
    if (routejayConfig.version) {
      bruJsonConfig.collectionVersion = routejayConfig.version;
    } else {
      delete bruJsonConfig.collectionVersion;
    }
    const stringifiedRoutejayConfig = await stringifyJson(bruJsonConfig);
    await writeFile(path.join(collectionPath, 'bruno.json'), stringifiedRoutejayConfig);

    const collectionContent = await stringifyCollection(collection.root, routejayConfig, { format });
    await writeFile(path.join(collectionPath, 'collection.bru'), collectionContent);
  } else {
    throw new Error(t('ERRORS.INVALID_FORMAT', { format }));
  }

  const { size, filesCount } = await getCollectionStats(collectionPath);
  routejayConfig.size = size;
  routejayConfig.filesCount = filesCount;

  // Send collection-opened event unless caller wants to handle it themselves (e.g., during onboarding)
  if (!options.skipOpenEvent) {
    mainWindow.webContents.send('main:collection-opened', collectionPath, uid, routejayConfig);
    ipcMain.emit('main:collection-opened', mainWindow, collectionPath, uid, routejayConfig);
  }

  // create folder and files based on collection
  await parseCollectionItems(collection.items, collectionPath);
  await parseEnvironments(collection.environments, collectionPath);

  return { collectionPath, uid, routejayConfig };
}

module.exports = {
  importCollection,
  findUniqueFolderName
};
