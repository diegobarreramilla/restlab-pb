import fileDialog from 'file-dialog';
import { RoutejayError } from 'utils/common/error';
import { safeParseJSON } from 'utils/common/index';
import i18n from 'src/i18n';

const readFile = (files) => {
  return new Promise((resolve, reject) => {
    const fileReader = new FileReader();
    fileReader.onload = (e) => resolve(safeParseJSON(e.target.result));
    fileReader.onerror = (err) => reject(err);
    fileReader.readAsText(files[0]);
  });
};

const postmanToRoutejay = (collection, options = {}) => {
  return new Promise((resolve, reject) => {
    window.ipcRenderer.invoke('renderer:convert-postman-to-routejay', collection, options)
      .then((result) => resolve(result))
      .catch((err) => {
        console.error('Error converting Postman to Routejay via Electron:', err);
        reject(new RoutejayError(i18n.t('ERRORS.CONVERSION_FAILED')));
      });
  });
};

const isPostmanCollection = (data) => {
  // Postman v3 collection format
  if (data.$kind === 'collection' && Array.isArray(data.items)) {
    return true;
  }

  // Newer Postman exports wrap the collection in a { collection: { ... } } envelope
  const info = data.info || data?.collection?.info;
  if (!info || typeof info !== 'object') {
    return false;
  }

  const schema = info.schema;
  if (typeof schema !== 'string') {
    return false;
  }

  // Only accept supported Postman v2.0 and v2.1 schemas
  const supportedSchemas = [
    'https://schema.getpostman.com/json/collection/v2.0.0/collection.json',
    'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    'https://schema.postman.com/json/collection/v2.0.0/collection.json',
    'https://schema.postman.com/json/collection/v2.1.0/collection.json'
  ];

  return supportedSchemas.includes(schema);
};

export { postmanToRoutejay, readFile, isPostmanCollection };
