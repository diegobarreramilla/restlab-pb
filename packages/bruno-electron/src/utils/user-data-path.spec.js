const path = require('path');
const { applyInstalledUserDataPath, findPortableDataPath } = require('./user-data-path');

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

describe('findPortableDataPath', () => {
  const only = (expected) => (candidate) => candidate === expected;

  it('finds restlab-data beside the Windows .exe', () => {
    const expected = path.join('C:\\RestLab', 'restlab-data');
    expect(findPortableDataPath({ platform: 'win32', env: {}, execPath: path.join('C:\\RestLab', 'restlab.exe'), isDirectory: only(expected) })).toBe(expected);
  });

  it('looks beside the portable .exe, not in the folder it extracts itself to', () => {
    const expected = path.join('/usb', 'restlab-data');
    const found = findPortableDataPath({ platform: 'win32', env: { PORTABLE_EXECUTABLE_DIR: '/usb' }, execPath: '/tmp/extracted/restlab.exe', isDirectory: only(expected) });
    expect(found).toBe(expected);
  });

  it('looks beside the AppImage file, not inside its mount', () => {
    const expected = path.join('/media/usb', 'restlab-data');
    const found = findPortableDataPath({ platform: 'linux', env: { APPIMAGE: '/media/usb/restlab.AppImage' }, execPath: '/tmp/.mount_x/restlab', isDirectory: only(expected) });
    expect(found).toBe(expected);
  });

  it('looks beside the .app bundle on macOS', () => {
    // `resolve`, as the code does: on Windows, where this test runs too, it puts a drive before the path
    const expected = path.resolve('/Volumes/usb', 'restlab-data');
    const found = findPortableDataPath({ platform: 'darwin', env: {}, execPath: '/Volumes/usb/RestLab.app/Contents/MacOS/RestLab', isDirectory: only(expected) });
    expect(found).toBe(expected);
  });

  it('is null without the folder', () => {
    expect(findPortableDataPath({ platform: 'linux', env: {}, execPath: '/opt/RestLab/restlab', isDirectory: () => false })).toBeNull();
  });
});
