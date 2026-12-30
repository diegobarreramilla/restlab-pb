import { RoutejayError } from 'utils/common/error';
import { validateSchema, transformItemsInCollection, updateUidsInCollection, hydrateSeqInCollection } from './common';
import { transformExampleStatusInCollection } from '@routejay/common';
import i18n from 'src/i18n';

const stripExportMetadata = (collection) => {
  delete collection.exportedAt;
  delete collection.exportedUsing;
  return collection;
};

// The settings travel as `brunoConfig` in an exported file, the name Bruno gives them, so that either app
// can open what the other exports.
const readExportedConfig = ({ brunoConfig, ...collection }) =>
  brunoConfig === undefined ? collection : { ...collection, routejayConfig: brunoConfig };

export const processRoutejayCollection = async (jsonData) => {
  try {
    let collection = readExportedConfig(stripExportMetadata(jsonData));
    collection = hydrateSeqInCollection(collection);
    collection = updateUidsInCollection(collection);
    collection = transformItemsInCollection(collection);
    collection = transformExampleStatusInCollection(collection);
    await validateSchema(collection);
    return collection;
  } catch (err) {
    console.error('Error processing Routejay collection:', err);
    throw new RoutejayError(i18n.t('ERRORS.IMPORT_COLLECTION_FAILED'));
  }
};

export const isRoutejayCollection = (data) => {
  // Check for Routejay collection format
  if (typeof data !== 'object' || data === null) {
    return false;
  }

  // Must have a version field that is a non-empty string
  if (typeof data.version !== 'string' || !data.version.trim()) {
    return false;
  }

  // Must have a name field that is a non-empty string
  if (typeof data.name !== 'string' || !data.name.trim()) {
    return false;
  }

  // Must have an items array
  if (!Array.isArray(data.items)) {
    return false;
  }

  return true;
};
