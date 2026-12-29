import { isPlainObject } from 'lodash';
import { isHttpUrl } from 'utils/url/index';
import { findApiSpecByPathname } from 'utils/api-specs';
import { isOpenApiSpec } from 'utils/importers/openapi-collection';
import i18n from 'src/i18n';

// Also applies the 3.x version and paths rules of isValidOpenApiSpec in routejay-electron/src/ipc/openapi-sync.js.
export const getOpenApiSpecError = (spec) => {
  if (!isOpenApiSpec(spec)) {
    return i18n.t('ERRORS.NOT_A_VALID_OPENAPI_3_SPEC');
  }
  if (spec.swagger) {
    return i18n.t('ERRORS.SWAGGER_2_NOT_SUPPORTED');
  }
  return spec.openapi.startsWith('3.') && isPlainObject(spec.paths) ? null : i18n.t('ERRORS.NOT_A_VALID_OPENAPI_3_SPEC');
};

export const isSpecSourceReady = (mode, value, workspaceSpecs) => {
  const source = (value || '').trim();
  if (mode === 'url') {
    return isHttpUrl(source);
  }
  if (mode === 'workspace') {
    return Boolean(findApiSpecByPathname(workspaceSpecs, source));
  }
  return Boolean(source);
};
