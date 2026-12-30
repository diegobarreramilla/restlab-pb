const { EventEmitter } = require('events');
const { restrictPermissionsInEverySession } = require('./web-permissions');

const page = (type, url) => ({ getType: () => type, getURL: () => url });
const APP = 'http://localhost:3000/';

const createSession = () => {
  const handlers = {};
  const app = new EventEmitter();
  restrictPermissionsInEverySession(app, (webContents) => webContents.getURL() === APP);
  app.emit('session-created', {
    setPermissionRequestHandler: (handler) => (handlers.request = handler),
    setPermissionCheckHandler: (handler) => (handlers.check = handler),
    setDevicePermissionHandler: (handler) => (handlers.device = handler)
  });
  const allows = (webContents, permission) => {
    const callback = jest.fn();
    handlers.request(webContents, permission, callback);
    const checked = handlers.check(webContents, permission);
    expect(callback).toHaveBeenCalledWith(checked);
    return checked;
  };
  return { allows, handlers };
};

describe('restrictPermissionsInEverySession', () => {
  it.each(['media', 'geolocation', 'notifications', 'clipboard-read', 'openExternal', 'fullscreen', 'display-capture'])(
    'denies %s to a previewed page',
    (permission) => {
      expect(createSession().allows(page('webview', 'https://example.test/'), permission)).toBe(false);
    }
  );

  it.each(['media', 'geolocation', 'notifications', 'clipboard-read'])('denies %s to the login window', (permission) => {
    expect(createSession().allows(page('window', 'https://login.example.test/'), permission)).toBe(false);
  });

  it('lets the login window open the provider\'s authenticator app', () => {
    expect(createSession().allows(page('window', 'https://login.example.test/'), 'openExternal')).toBe(true);
  });

  it('lets the app use the clipboard and nothing it does not need', () => {
    const { allows } = createSession();
    expect(allows(page('window', APP), 'clipboard-read')).toBe(true);
    expect(allows(page('window', APP), 'clipboard-sanitized-write')).toBe(true);
    expect(allows(page('window', APP), 'media')).toBe(false);
  });

  it('denies a request that comes without a page, and every device', () => {
    const { allows, handlers } = createSession();
    expect(allows(null, 'geolocation')).toBe(false);
    expect(handlers.device({ deviceType: 'usb' })).toBe(false);
  });
});
