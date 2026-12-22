const path = require('path');

// Installed builds keep their data in <appData>/<APP_NAME> (~/.config/RestLab on Linux), as
// docs/guide says. Without this, Electron names the folder after package.json's `name`, which is
// still `bruno`, and an installed RestLab would share its profile with an installed Bruno.
// Development keeps its current folder, and an explicit --user-data-dir always wins.
// Must run before anything reads app.getPath('userData'), stores included.
const applyInstalledUserDataPath = (app, appName) => {
  if (!app.isPackaged || app.commandLine.hasSwitch('user-data-dir')) {
    return null;
  }
  const userDataPath = path.join(app.getPath('appData'), appName);
  app.setPath('userData', userDataPath);
  return userDataPath;
};

module.exports = { applyInstalledUserDataPath };
