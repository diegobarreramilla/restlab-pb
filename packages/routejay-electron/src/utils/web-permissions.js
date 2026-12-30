// Without a handler, Electron grants every permission a page asks for: camera, microphone, location,
// reading the clipboard... without asking anybody. Pages of others are shown in webviews (the HTML
// preview of a response) and in the OAuth2 login window, so each session starts with this short list.
const GUEST_PERMISSIONS = new Set(['clipboard-sanitized-write']);

// The app's own window, and the login window, where a provider may need to open its authenticator
// app or read its own cookies from a frame.
const WINDOW_PERMISSIONS = new Set([
  ...GUEST_PERMISSIONS,
  'fullscreen',
  'openExternal',
  'storage-access',
  'top-level-storage-access'
]);

const isPermissionAllowed = (webContents, permission, { isApp }) => {
  // Service workers and frames of other sites come without webContents
  if (!webContents || webContents.getType() !== 'window') return GUEST_PERMISSIONS.has(permission);
  return WINDOW_PERMISSIONS.has(permission) || (permission === 'clipboard-read' && isApp(webContents));
};

const restrictPermissionsInEverySession = (app, isApp) => {
  app.on('session-created', (session) => {
    session.setPermissionRequestHandler((webContents, permission, callback) =>
      callback(isPermissionAllowed(webContents, permission, { isApp })));
    session.setPermissionCheckHandler((webContents, permission) =>
      isPermissionAllowed(webContents, permission, { isApp }));
    session.setDevicePermissionHandler(() => false);
  });
};

module.exports = { restrictPermissionsInEverySession };
