import { RoutejayError } from 'utils/common/error';
import { openApiToRoutejay, openApiToRoutejayWithReport } from '@routejay/converters';
import i18n from 'src/i18n';

export const convertOpenapiToRoutejay = (data, options = {}) => {
  try {
    return openApiToRoutejay(data, options);
  } catch (err) {
    console.error('Error converting OpenAPI to Routejay:', err);
    throw new RoutejayError(i18n.t('ERRORS.IMPORT_COLLECTION_FAILED_2') + err.message);
  }
};

/** The collection plus `issues` and the counts of the import report (see `openApiToRoutejayWithReport`). */
export const convertOpenapiToRoutejayWithReport = (data, options = {}) => {
  try {
    return openApiToRoutejayWithReport(data, options);
  } catch (err) {
    console.error('Error converting OpenAPI to Routejay:', err);
    throw new RoutejayError(i18n.t('ERRORS.IMPORT_COLLECTION_FAILED_2') + err.message);
  }
};

export const isOpenApiSpec = (data) => {
  if (!data || typeof data !== 'object') {
    return false;
  }

  if (typeof data.info !== 'object' || data.info === null) {
    return false;
  }

  if (typeof data.openapi === 'string' && data.openapi.trim().length) {
    return true;
  }

  if (typeof data.swagger === 'string' && data.swagger.trim().length) {
    return true;
  }

  return false;
};

export const isSwagger2Spec = (spec) => Boolean(spec?.swagger) && String(spec.swagger).startsWith('2');

export const buildOpenApiSyncRoutejayConfig = (collection, { sourceUrl, groupBy, authPlacement, requestNameSource }) => ({
  version: collection.version || '1',
  name: collection.name || i18n.t('REQUEST_TABS.UNTITLED_COLLECTION'),
  type: 'collection',
  ignore: ['node_modules', '.git'],
  ...collection.routejayConfig,
  openapi: [{ sourceUrl, groupBy, authPlacement, requestNameSource, autoCheck: true, autoCheckInterval: 5 }]
});
