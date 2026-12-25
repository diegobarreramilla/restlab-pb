const fs = require('fs');
const path = require('path');
const { parseRunData, RunDataError } = require('@usebruno/common').utils;
const { t } = require('../i18n');

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const explain = (error) => {
  if (error instanceof RunDataError) return t(`RUN_DATA.${error.code}`, error.values);
  if (error?.code === 'ENOENT') return t('RUN_DATA.NOT_FOUND');
  return t('RUN_DATA.UNREADABLE', { reason: error?.message });
};

/** The columns and rows of a data file, or why it could not be read, in the user's language. */
const readRunDataFile = async (filePath) => {
  try {
    const { size } = await fs.promises.stat(filePath);
    if (size > MAX_FILE_SIZE) return { error: t('RUN_DATA.TOO_LARGE', { size: MAX_FILE_SIZE / (1024 * 1024) }) };
    const format = path.extname(filePath).toLowerCase() === '.json' ? 'json' : 'csv';
    return parseRunData(await fs.promises.readFile(filePath, 'utf8'), format);
  } catch (error) {
    return { error: explain(error) };
  }
};

module.exports = { readRunDataFile };
