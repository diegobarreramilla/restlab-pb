const os = require('os');
const { app, ipcMain } = require('electron');
const { get } = require('lodash');
const { getPreferences } = require('../store/preferences');
const { isPortable } = require('../utils/user-data-path');
const { redactFreeText, DEFAULT_POLICY } = require('../utils/redaction');

/**
 * What goes into a bug report.
 *
 * Help › Copy Diagnostic Information: a text to paste into a bug report. Routejay collects nothing by itself, so
 * this is how a report gets the facts that matter. Only the fields listed here go in, never a value the user
 * typed (no paths, hosts, names, keys or URLs); the user sees the whole text before copying it.
 */

const installKind = ({ platform, env, portable, packaged }) => {
  if (!packaged) return 'development';
  if (portable) return 'portable';
  if (platform === 'linux') return env.APPIMAGE ? 'AppImage' : 'package (deb/rpm)';
  if (platform === 'win32') return env.PORTABLE_EXECUTABLE_DIR ? 'portable exe' : 'installer';
  if (platform === 'darwin') return 'app';
  return 'unknown';
};

const onOff = (value) => (value ? 'on' : 'off');

const buildDiagnostics = ({ versions, platform, release, arch, locale, env, portable, packaged, preferences }) => {
  const pref = (key, fallback) => get(preferences, key, fallback);
  const lines = [
    `Routejay ${versions.app}`,
    `Electron ${versions.electron} · Chromium ${versions.chrome} · Node ${versions.node}`,
    `System: ${platform} ${release} (${arch}) · locale ${locale}`,
    `Install: ${installKind({ platform, env, portable, packaged })}`,
    '',
    'Settings:',
    `- language: ${pref('display.language', 'system')}`,
    `- strict network mode: ${onOff(pref('general.strictNetwork', false))}`,
    `- automatic updates: ${onOff(pref('updates.automatic', true))}`,
    `- proxy: ${pref('proxy.disabled', false) ? 'off' : pref('proxy.source', 'inherit')}`,
    `- SSL verification: ${onOff(pref('request.sslVerification', true))}`,
    `- custom CA certificate: ${onOff(pref('request.customCaCertificate.enabled', false))}`,
    `- client certificates: ${(pref('request.clientCertificates.certs', []) || []).length}`,
    `- request timeout: ${pref('request.timeout', 0)} ms`,
    `- OAuth2 in system browser: ${onOff(pref('request.oauth2.useSystemBrowser', false))}`,
    `- AI: ${onOff(pref('ai.enabled', false))}`,
    `- autosave: ${onOff(pref('autoSave.enabled', false))}`,
    `- zoom: ${pref('display.zoomPercentage', 100)}%`
  ];
  return lines.join('\n');
};

const getDiagnostics = () => buildDiagnostics({
  versions: { app: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node },
  platform: process.platform,
  release: os.release(),
  arch: process.arch,
  locale: app.getLocale(),
  env: process.env,
  portable: isPortable(),
  packaged: app.isPackaged,
  preferences: getPreferences()
});

/** A bug report's title and body with credential-shaped values masked, before it goes to GitHub or the clipboard. */
const redactReportText = ({ title, body } = {}) => ({
  title: redactFreeText(String(title ?? ''), DEFAULT_POLICY),
  body: body == null ? body : redactFreeText(String(body), DEFAULT_POLICY)
});

const registerDiagnosticsIpc = () => {
  ipcMain.handle('renderer:diagnostics:get', () => getDiagnostics());
  ipcMain.handle('renderer:redact-report-text', (event, report) => redactReportText(report));
};

module.exports = registerDiagnosticsIpc;
module.exports.buildDiagnostics = buildDiagnostics;
module.exports.redactReportText = redactReportText;
