import i18n from 'src/i18n';

// Read when shown, so they follow the interface's language.
export const SPEC_PREVIEW_ERRORS = {
  get EMPTY() {
    return i18n.t('MESSAGES.PREVIEW_EMPTY');
  },
  get INVALID_YAML_JSON() {
    return i18n.t('MESSAGES.PREVIEW_INVALID_CONTENT');
  },
  get INVALID_OPENAPI() {
    return i18n.t('MESSAGES.PREVIEW_INVALID_OPENAPI');
  },
  get TIMEOUT() {
    return i18n.t('MESSAGES.PREVIEW_TIMEOUT');
  }
};
