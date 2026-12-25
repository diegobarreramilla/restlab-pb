import i18n from 'src/i18n';
import { validateNameError as sharedValidateNameError } from '@usebruno/common/utils';

// Name/filename helpers are the single shared implementation in @usebruno/common.
// Re-exported here so existing `utils/common/regex` import paths keep working.
export { sanitizeName, validateName } from '@usebruno/common/utils';

const NAME_ERROR_KEYS = {
  'Name cannot be empty.': 'MESSAGES.NAME_CANNOT_BE_EMPTY',
  'Name cannot exceed 255 characters.': 'MESSAGES.NAME_TOO_LONG',
  'Name cannot be a reserved device name.': 'MESSAGES.NAME_RESERVED'
};

// The shared rule answers in English; the interface says it in its own language.
export const validateNameError = (name) => {
  const error = sharedValidateNameError(name);
  if (!error) return error;
  const character = error.match(/Invalid character '([\s\S]+)'\.$/)?.[1];
  if (character) return i18n.t('MESSAGES.NAME_BAD_CHARACTER', { character });
  return i18n.t(NAME_ERROR_KEYS[error] || 'MESSAGES.NAME_INVALID');
};

export const variableNameRegex = /^[\w-.]*$/;

// HTTP header name should not contain spaces, newlines, or control characters
export const headerNameRegex = /^[^\s\r\n]*$/;

// HTTP header value should not contain newlines
export const headerValueRegex = /^[^\r\n]*$/;
