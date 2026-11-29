import trim from 'lodash/trim';
import platform from 'platform';
import path from './path';
import i18n from 'src/i18n';

export const isElectron = () => {
  if (!window) {
    return false;
  }

  return window.ipcRenderer ? true : false;
};

export const resolveRequestFilename = (name, extension = 'bru') => {
  return `${trim(name)}.${extension}`;
};

export const getSubdirectoriesFromRoot = (rootPath, pathname) => {
  const relativePath = path.relative(rootPath, pathname);
  if (!relativePath || path.isAbsolute(relativePath)) {
    return [];
  }
  const segments = relativePath.split(path.sep);
  return segments[0] === '..' ? [] : segments;
};

export const isWindowsOS = () => {
  const os = platform.os;
  const osFamily = os.family.toLowerCase();

  return osFamily.includes('windows');
};

export const isMacOS = () => {
  const os = platform.os;
  const osFamily = os.family.toLowerCase();

  return osFamily.includes('os x');
};

export const isLinuxOS = () => {
  const os = platform.os;
  const osFamily = os.family.toLowerCase();

  return osFamily.includes('linux') || osFamily.includes('ubuntu') || osFamily.includes('debian') || osFamily.includes('fedora') || osFamily.includes('centos') || osFamily.includes('arch');
};

export const getPlatformModifierKey = () => {
  return isMacOS() ? '⌘' : 'Ctrl';
};

export const getRevealInFolderLabel = () => {
  if (isMacOS()) return i18n.t('COMMON.REVEAL_IN_FINDER');
  if (isWindowsOS()) return i18n.t('COMMON.REVEAL_IN_FILE_EXPLORER');
  return i18n.t('COMMON.REVEAL_IN_FILE_MANAGER');
};

export const getAppInstallDate = () => {
  let dateString = localStorage.getItem('bruno.installedOn');

  if (!dateString) {
    dateString = new Date().toISOString();
    localStorage.setItem('bruno.installedOn', dateString);
  }

  const date = new Date(dateString);
  return date;
};
