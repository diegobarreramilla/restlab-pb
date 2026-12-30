import { RoutejayError } from 'utils/common/error';
import { buildEnvVariable, coerceEnvColor } from 'utils/environments';
import { coerceEnvName, dedupeImportedSecrets, validatedEnvironmentExtendsFrom } from '@routejay/common/utils';
import i18n from 'src/i18n';

const validateRoutejayEnvironment = (env, filePath, fileName) => {
  if (!env || typeof env !== 'object') {
    throw new RoutejayError(i18n.t('ERRORS.INVALID_ENVIRONMENT_EXPECTED_AN_OBJECT'));
  }

  const name = coerceEnvName(env.name);
  if (name === null) {
    throw new RoutejayError(i18n.t('ERRORS.INVALID_ENVIRONMENT_MISSING_OR_INVALID_NAME'));
  }

  if (!Array.isArray(env.variables)) {
    throw new RoutejayError(i18n.t('ERRORS.INVALID_ENVIRONMENT_MISSING_OR_INVALID_VARIABLES_ARRAY'));
  }

  // Validate each variable
  env.variables.forEach((variable, index) => {
    if (!variable || typeof variable !== 'object') {
      throw new RoutejayError(i18n.t('ERRORS.INVALID_VARIABLE_AT_INDEX_EXPECTED_AN_OBJECT', { index }));
    }
    if (!variable.name || typeof variable.name !== 'string') {
      throw new RoutejayError(i18n.t('ERRORS.INVALID_VARIABLE_AT_INDEX_MISSING_OR_INVALID_NAME', { index }));
    }
  });

  const environmentExtendsFrom = validatedEnvironmentExtendsFrom(env.extends);
  const hasExtendsReference = env.extends !== undefined && env.extends !== null && env.extends !== '';
  if (hasExtendsReference && !environmentExtendsFrom) {
    throw new RoutejayError(i18n.t('ERRORS.INVALID_ENVIRONMENT_EXTENDS_IS_NOT_A_VALID_ENVIRONMENT'));
  }

  const variables = env.variables.map((envVariable) => buildEnvVariable({ envVariable, withUuid: true }));

  return {
    name,
    variables: dedupeImportedSecrets(variables),
    color: coerceEnvColor(env.color),
    extends: environmentExtendsFrom,
    filePath,
    fileName
  };
};

const processEnvironmentData = (data, fileName, filePath) => {
  const valid = [];
  const invalid = [];

  try {
    // Handle new single-file format with environments array
    if (data.info && data.info.type === 'bruno-environment' && Array.isArray(data.environments)) {
      data.environments.forEach((env, index) => {
        try {
          valid.push(validateRoutejayEnvironment(env, filePath, fileName));
        } catch (err) {
          invalid.push({ fileName, error: err.message });
        }
      });
      return { valid, invalid };
    }

    // Handle array of environments (old format)
    if (Array.isArray(data)) {
      data.forEach((env, index) => {
        try {
          valid.push(validateRoutejayEnvironment(env, filePath, fileName));
        } catch (err) {
          invalid.push({ fileName, error: err.message });
        }
      });
      return { valid, invalid };
    }

    // Handle single environment object
    try {
      valid.push(validateRoutejayEnvironment(data, filePath, fileName));
    } catch (err) {
      invalid.push({ fileName, error: err.message });
    }
    return { valid, invalid };
  } catch (err) {
    invalid.push({ fileName, error: i18n.t('MESSAGES.PROCESS_FILE_FAILED', { fileName, reason: err.message }) });
    return { valid, invalid };
  }
};

const processFiles = (parsedFiles) => {
  const allValid = [];
  const allInvalid = [];

  for (const parsedFile of parsedFiles) {
    try {
      const { valid, invalid } = processEnvironmentData(parsedFile.content, parsedFile.fileName, parsedFile.filePath);
      allValid.push(...valid);
      allInvalid.push(...invalid);
    } catch (err) {
      allInvalid.push({ fileName: parsedFile.fileName, error: i18n.t('MESSAGES.PROCESS_FILE_FAILED', { fileName: parsedFile.fileName, reason: err.message }) });
    }
  }

  return { valid: allValid, invalid: allInvalid };
};

const importRoutejayEnvironment = (parsedFiles) => {
  try {
    if (!parsedFiles || parsedFiles.length === 0) {
      throw new RoutejayError(i18n.t('ERRORS.NO_FILES_PROVIDED'));
    }

    const result = processFiles(parsedFiles);
    return result;
  } catch (err) {
    console.error(err);
    throw err instanceof RoutejayError ? err : new RoutejayError(i18n.t('ERRORS.IMPORT_ROUTEJAY_ENVIRONMENT_FAILED'));
  }
};

export { importRoutejayEnvironment, processEnvironmentData };
export default importRoutejayEnvironment;
