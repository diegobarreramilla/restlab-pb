const path = require('path');
const { ipcMain } = require('electron');
const { readRunDataFile } = require('../utils/run-data');

const registerRunDataIpc = () => {
  // What the runner screen shows of the file. The rows stay here: a run reads them again when it starts.
  ipcMain.handle('renderer:describe-run-data', async (_, filePath) => {
    if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) throw new Error('invalid-path');
    const { error, columns, rows } = await readRunDataFile(filePath);
    return error ? { error } : { columns, rowCount: rows.length };
  });
};

module.exports = registerRunDataIpc;
