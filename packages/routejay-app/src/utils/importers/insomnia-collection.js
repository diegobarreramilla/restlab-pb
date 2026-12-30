import { RoutejayError } from 'utils/common/error';
import { insomniaToRoutejay, insomniaToRoutejayWithReport } from '@routejay/converters';
import i18n from 'src/i18n';

export const convertInsomniaToRoutejay = (data) => {
  try {
    return insomniaToRoutejay(data);
  } catch (err) {
    console.error('Error converting Insomnia to Routejay:', err);
    throw new RoutejayError(i18n.t('ERRORS.IMPORT_COLLECTION_FAILED_2') + err.message);
  }
};

// Same conversion as above, plus what it kept and left out (issues and item counts).
export const convertInsomniaToRoutejayWithReport = (data) => {
  try {
    return insomniaToRoutejayWithReport(data);
  } catch (err) {
    console.error('Error converting Insomnia to Routejay:', err);
    throw new RoutejayError(i18n.t('ERRORS.IMPORT_COLLECTION_FAILED_2') + err.message);
  }
};

export const isInsomniaCollection = (data) => {
  // Check for Insomnia v5 collection format – collection array must be present
  if (typeof data.type === 'string' && data.type.startsWith('collection.insomnia.rest/5')) {
    return Array.isArray(data.collection);
  }

  // Check for Insomnia v4 export format – must have __export_format and resources array
  if (data._type === 'export') {
    return Array.isArray(data.resources) && typeof data.__export_format === 'number';
  }

  return false;
};
