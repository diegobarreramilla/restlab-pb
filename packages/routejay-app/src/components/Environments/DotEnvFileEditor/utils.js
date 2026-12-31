import { uuid } from 'utils/common';
import { utils } from '@routejay/common';

export const variablesToRaw = (variables, rawContent) => {
  return rawContent ? utils.patchDotenv(rawContent, variables) : utils.jsonToDotenv(variables);
};

export const rawToVariables = (rawContent) => {
  if (!rawContent || rawContent.trim() === '') {
    return [];
  }

  return Object.entries(utils.parseDotenv(rawContent)).map(([name, value]) => ({
    uid: uuid(),
    name,
    value,
    enabled: true,
    secret: false
  }));
};

export const MIN_TABLE_HEIGHT = 35 * 2;
// Rows drawn below the visible ones, so that scrolling a short window shows no blanks
export const ROWS_KEPT_BELOW_VIEW = { top: 0, bottom: 300 };
