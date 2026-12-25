import { each } from 'lodash';
import i18n from 'src/i18n';

const MAX_SKIPPED_FILES_LISTED = 5;

const hasValue = (value) => value !== undefined && value !== null && value !== '';

export const getEnvironmentVariablesKeyValuePairs = (envVariables) => {
  const variables = {};
  each(envVariables, (variable) => {
    if (variable.name && variable.enabled && !variable.secret && hasValue(variable.value)) {
      variables[variable.name] = variable.value;
    }
  });
  return variables;
};

export const buildSpecVariables = ({ collectionVariables, envVariables, environment }) => {
  const environmentVariables = environment ? envVariables?.[environment] || {} : {};

  // An enabled secret wins at runtime over a collection or plain environment variable of the same name,
  // so keep its placeholder
  const secretNames = new Set();
  each(environmentVariables, (variable) => {
    if (variable.enabled && variable.secret) secretNames.add(variable.name);
  });
  const withoutSecretNames = (values) => Object.fromEntries(Object.entries(values).filter(([name]) => !secretNames.has(name)));

  return {
    ...withoutSecretNames(collectionVariables || {}),
    ...withoutSecretNames(getEnvironmentVariablesKeyValuePairs(environmentVariables))
  };
};

export const buildSkippedFilesMessage = (skipped) => {
  const listed = skipped.slice(0, MAX_SKIPPED_FILES_LISTED);
  const remaining = skipped.length - listed.length;
  const names = listed.join(', ');
  const summary = remaining > 0 ? i18n.t('APP.NAMES_AND_MORE', { names, count: remaining }) : names;
  return i18n.t('APP.COULD_NOT_PARSE_SKIPPED', { summary, count: skipped.length });
};

export const buildExportWarningsMessage = (warnings) => {
  return i18n.t('APP.CREATED_WITH_WARNINGS', { count: warnings.length });
};
