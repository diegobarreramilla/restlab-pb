import i18n from 'src/i18n';
import { variableNameRegex } from './regex';

/**
 * Returns the list of invalid variable names from a variables array.
 * Skips empty/placeholder names (empty string or whitespace-only).
 */
export const getInvalidVariableNames = (variables) => {
  if (!variables || !Array.isArray(variables)) return [];
  return variables
    .filter((variable) => variable.name && variable.name.trim() !== '' && !variableNameRegex.test(variable.name))
    .map((variable) => variable.name);
};

/**
 * Checks whether any variable in the array has an invalid name.
 * Uses variableNameRegex from regex.js — names may only contain
 * word characters (\\w), hyphens, and dots.
 */
export const hasInvalidVariableNames = (variables) => {
  return getInvalidVariableNames(variables).length > 0;
};

/** The message for badly named variables, as a save rejection or a toast. */
export const invalidVariableNamesError = (names) => i18n.t('ENVIRONMENTS.INVALID_VARIABLE_NAMES', { names: names.join(', ') });

export const invalidVariableNameError = () => i18n.t('ENVIRONMENTS.INVALID_VARIABLE_NAME_CHARACTERS');
