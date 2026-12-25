const { ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL, fileURLToPath } = require('url');
const { canonicalPath } = require('../utils/filesystem');
const { t } = require('../i18n');

const WSDL_MAX_SCHEMA_FILE_SIZE = 10 * 1024 * 1024;
const WSDL_SCHEMA_EXTENSIONS = ['.xsd', '.wsdl'];

const resolveWsdlSchemaRef = async (baseUri, ref) => {
  if (typeof baseUri !== 'string' || !baseUri.length) {
    throw new Error(t('ERRORS.INVALID_BASE_URI_FOR_SCHEMA_RESOLUTION'));
  }
  if (typeof ref !== 'string' || !ref.length) {
    throw new Error(t('ERRORS.INVALID_SCHEMA_REFERENCE'));
  }

  const base = path.isAbsolute(baseUri) ? pathToFileURL(baseUri) : new URL(baseUri);
  const target = new URL(ref, base);

  if (target.protocol !== 'file:') {
    throw new Error(t('ERRORS.REMOTE_SCHEMA_REFERENCES_ARE_NOT_SUPPORTED', { ref }));
  }

  if (target.host !== base.host) {
    throw new Error(t('ERRORS.SCHEMA_REFERENCES_MUST_STAY_ON_THE_IMPORTING_DOCUMENT', { ref }));
  }

  const targetPath = fileURLToPath(target);

  if (!WSDL_SCHEMA_EXTENSIONS.includes(path.extname(targetPath).toLowerCase())) {
    throw new Error(t('ERRORS.SCHEMA_REFERENCES_MUST_POINT_AT_A_FILE', { extensions: WSDL_SCHEMA_EXTENSIONS.join('/'), ref }));
  }

  const stats = await fs.promises.stat(targetPath);
  if (!stats.isFile()) {
    throw new Error(t('ERRORS.SCHEMA_REFERENCE_IS_NOT_A_FILE', { targetPath }));
  }
  if (stats.size > WSDL_MAX_SCHEMA_FILE_SIZE) {
    throw new Error(t('ERRORS.SCHEMA_FILE_EXCEEDS_THE_MB_LIMIT', { size: WSDL_MAX_SCHEMA_FILE_SIZE / (1024 * 1024), targetPath }));
  }

  const text = await fs.promises.readFile(targetPath, 'utf8');
  return { text, uri: target.href, key: pathToFileURL(canonicalPath(targetPath)).href };
};

const registerWsdlIpc = () => {
  ipcMain.handle('renderer:resolve-wsdl-schema-ref', (event, baseUri, ref) => resolveWsdlSchemaRef(baseUri, ref));
};

module.exports = { registerWsdlIpc, resolveWsdlSchemaRef };
