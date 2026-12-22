const path = require('path');
const { applyInstalledUserDataPath } = require('./user-data-path');

const makeApp = ({ isPackaged, userDataDirSwitch = false }) => ({
  isPackaged,
  commandLine: { hasSwitch: jest.fn((name) => name === 'user-data-dir' && userDataDirSwitch) },
  getPath: jest.fn((name) => (name === 'appData' ? '/home/me/.config' : `/unexpected/${name}`)),
  setPath: jest.fn()
});

describe('applyInstalledUserDataPath', () => {
  it('puts an installed app\'s data in <appData>/<app name>, not in the package name\'s folder', () => {
    const app = makeApp({ isPackaged: true });
    const result = applyInstalledUserDataPath(app, 'RestLab');
    expect(app.setPath).toHaveBeenCalledWith('userData', path.join('/home/me/.config', 'RestLab'));
    expect(result).toBe(path.join('/home/me/.config', 'RestLab'));
  });

  it('leaves development alone', () => {
    const app = makeApp({ isPackaged: false });
    expect(applyInstalledUserDataPath(app, 'RestLab')).toBeNull();
    expect(app.setPath).not.toHaveBeenCalled();
  });

  it('lets an explicit --user-data-dir win in an installed app', () => {
    const app = makeApp({ isPackaged: true, userDataDirSwitch: true });
    expect(applyInstalledUserDataPath(app, 'RestLab')).toBeNull();
    expect(app.setPath).not.toHaveBeenCalled();
  });
});
