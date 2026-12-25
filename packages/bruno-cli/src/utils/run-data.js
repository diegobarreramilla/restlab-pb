const fs = require('fs');
const path = require('path');
const { parseRunData, planIterations, isValidIterationCount } = require('@usebruno/common').utils;
const { EXIT_STATUS } = require('../constants');

const failWith = (message, exitStatus) => Object.assign(new Error(message), { exitStatus });

/** The variables each iteration of a run starts with. One iteration without variables when nothing was asked. */
const readIterations = ({ csvFilePath, jsonFilePath, iterationCount, basePath }) => {
  if (iterationCount !== undefined && !isValidIterationCount(iterationCount)) {
    throw failWith('--iteration-count must be a whole number greater than zero', EXIT_STATUS.ERROR_GENERIC);
  }
  if (csvFilePath && jsonFilePath) {
    throw failWith('Use either --csv-file-path or --json-file-path, not both', EXIT_STATUS.ERROR_GENERIC);
  }
  const filePath = csvFilePath || jsonFilePath;
  if (!filePath) {
    // An option without its value, as an unset variable of a pipeline leaves it, must not run without the data
    if (csvFilePath !== undefined || jsonFilePath !== undefined) {
      throw failWith('The path of the data file is missing', EXIT_STATUS.ERROR_FILE_NOT_FOUND);
    }
    return planIterations({ count: iterationCount });
  }

  const resolvedPath = path.resolve(basePath, filePath);
  if (!fs.existsSync(resolvedPath)) {
    throw failWith(`Data file not found: ${filePath}`, EXIT_STATUS.ERROR_FILE_NOT_FOUND);
  }
  try {
    const { rows } = parseRunData(fs.readFileSync(resolvedPath, 'utf8'), csvFilePath ? 'csv' : 'json');
    return planIterations({ rows, count: iterationCount });
  } catch (error) {
    throw failWith(`Could not read the data of ${filePath}: ${error.message}`, EXIT_STATUS.ERROR_INVALID_FILE);
  }
};

module.exports = { readIterations };
