import { BrunoError } from 'utils/common/error';
import { insomniaToBruno, insomniaToBrunoWithReport } from '@usebruno/converters';
import i18n from 'src/i18n';

export const convertInsomniaToBruno = (data) => {
  try {
    return insomniaToBruno(data);
  } catch (err) {
    console.error('Error converting Insomnia to Bruno:', err);
    throw new BrunoError(i18n.t('ERRORS.IMPORT_COLLECTION_FAILED_2') + err.message);
  }
};

// Same conversion as above, plus what it kept and left out (issues and item counts).
export const convertInsomniaToBrunoWithReport = (data) => {
  try {
    return insomniaToBrunoWithReport(data);
  } catch (err) {
    console.error('Error converting Insomnia to Bruno:', err);
    throw new BrunoError(i18n.t('ERRORS.IMPORT_COLLECTION_FAILED_2') + err.message);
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
