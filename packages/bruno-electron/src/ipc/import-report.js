const fs = require('node:fs');
const { ipcMain, dialog } = require('electron');
const { t } = require('../i18n');

const MAX_REPORT_LENGTH = 5 * 1024 * 1024;

/**
 * Asks where to save an import report and writes it there. Local disk only: the text was built
 * in the renderer from the user's own import, and nothing leaves the machine.
 */
const saveImportReport = async (mainWindow, { defaultFileName, content } = {}) => {
  if (typeof content !== 'string' || !content) {
    throw new Error(t('ERRORS.THE_REPORT_IS_EMPTY'));
  }
  if (content.length > MAX_REPORT_LENGTH) {
    throw new Error(t('ERRORS.THE_REPORT_IS_TOO_LARGE_TO_SAVE'));
  }
  const fileName = typeof defaultFileName === 'string' && defaultFileName ? defaultFileName : 'import-report.txt';

  const { filePath, canceled } = await dialog.showSaveDialog(mainWindow, {
    title: t('DIALOG.SAVE_IMPORT_REPORT'),
    defaultPath: fileName,
    filters: [{ name: t('DIALOG.TEXT_FILES'), extensions: ['txt'] }]
  });

  if (canceled || !filePath) {
    return { saved: false, canceled: true };
  }

  await fs.promises.writeFile(filePath, content, 'utf8');
  return { saved: true, filePath };
};

const registerImportReportIpc = (mainWindow) => {
  ipcMain.handle('renderer:save-import-report', (event, report) => saveImportReport(mainWindow, report));
};

module.exports = registerImportReportIpc;
module.exports.saveImportReport = saveImportReport;
