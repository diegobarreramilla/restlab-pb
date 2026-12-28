const mockWebRequest = {};

jest.mock('electron', () => ({
  BrowserWindow: class {
    static getAllWindows = () => [];
    webContents = {
      on: () => {},
      session: {
        webRequest: new Proxy({}, { get: (_target, event) => (listener) => (mockWebRequest[event] = listener) })
      }
    };

    on() {}
    show() {}
    loadURL() {
      return Promise.resolve();
    }
  }
}));
jest.mock('../../store/preferences', () => ({ preferencesUtil: { shouldVerifyTls: () => true } }));

const { authorizeUserInWindow } = require('./authorize-user-in-window');

const headersSentTo = (url) => {
  const callback = jest.fn();
  mockWebRequest.onBeforeSendHeaders({ id: 1, method: 'GET', url, resourceType: 'mainFrame', requestHeaders: {} }, callback);
  return callback.mock.calls[0][0].requestHeaders;
};

describe('authorizeUserInWindow', () => {
  it('sends the additional headers to the authorization server and to no other', () => {
    authorizeUserInWindow({
      authorizeUrl: 'https://auth.example.test/authorize',
      callbackUrl: 'https://app.example.test/callback',
      session: 'test',
      additionalHeaders: { 'X-Api-Key': 'secret' }
    });

    expect(headersSentTo('https://auth.example.test/login')).toEqual({ 'X-Api-Key': 'secret' });
    expect(headersSentTo('https://other.example.test/login')).toEqual({});
    expect(headersSentTo('http://auth.example.test/login')).toEqual({});
  });
});
