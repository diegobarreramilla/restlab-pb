const fs = require('fs');
const path = require('path');

// Portable mode: a folder with this name next to the app keeps all of Routejay's data (preferences,
// environments, secrets, history) instead of the system profile, so the app can travel on a USB drive.
const PORTABLE_DATA_FOLDER = 'routejay-data';

const DEVELOPMENT_DATA_FOLDER = 'routejay-dev';

let portableDataPath = null;

/**
 * The folder next to the app, where a portable data folder would be: beside the .exe on Windows (the
 * portable .exe extracts itself to a temporary folder and tells where it came from), beside the AppImage
 * file, and beside the .app bundle on macOS.
 */
const getAppLocation = ({ platform, env, execPath }) => {
  if (env.PORTABLE_EXECUTABLE_DIR) return env.PORTABLE_EXECUTABLE_DIR;
  if (platform === 'linux' && env.APPIMAGE) return path.dirname(env.APPIMAGE);
  if (platform === 'darwin') {
    // .../Routejay.app/Contents/MacOS/Routejay
    return path.resolve(path.dirname(execPath), '..', '..', '..');
  }
  return path.dirname(execPath);
};

const findPortableDataPath = ({ platform, env, execPath, isDirectory }) => {
  const candidate = path.join(getAppLocation({ platform, env, execPath }), PORTABLE_DATA_FOLDER);
  return isDirectory(candidate) ? candidate : null;
};

const isDirectory = (candidate) => {
  try {
    return fs.statSync(candidate).isDirectory();
  } catch {
    return false;
  }
};

// Installed builds keep their data in <appData>/<APP_NAME> (~/.config/Routejay on Linux), as
// docs/guide says. Without this, Electron names the folder after package.json's `name`.
// A portable data folder next to the app wins over that; an explicit --user-data-dir wins over both.
// Development has a folder of its own: `routejay` and `Routejay` are the same folder on Windows and macOS, and
// the single-instance lock lives in it, so a development app sharing it would close when the installed one is open.
// Must run before anything reads app.getPath('userData'), stores included.
const applyUserDataPath = (app, appName) => {
  if (app.commandLine.hasSwitch('user-data-dir')) {
    return null;
  }
  if (!app.isPackaged) {
    const developmentPath = path.join(app.getPath('appData'), DEVELOPMENT_DATA_FOLDER);
    app.setPath('userData', developmentPath);
    return developmentPath;
  }
  portableDataPath = findPortableDataPath({ platform: process.platform, env: process.env, execPath: process.execPath, isDirectory });
  const userDataPath = portableDataPath || path.join(app.getPath('appData'), appName);
  app.setPath('userData', userDataPath);
  if (portableDataPath) {
    // Chromium's own files (cache, GPU cache, crash reports) would otherwise go to the system profile.
    app.setPath('sessionData', userDataPath);
    app.setPath('crashDumps', path.join(userDataPath, 'crashes'));
    app.setPath('logs', path.join(userDataPath, 'logs'));
  }
  return userDataPath;
};

const isPortable = () => Boolean(portableDataPath);

module.exports = { applyUserDataPath, findPortableDataPath, isPortable, PORTABLE_DATA_FOLDER };
