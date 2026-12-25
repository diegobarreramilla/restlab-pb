jest.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [] }, session: {}, ipcMain: { handle: jest.fn() } }));
jest.mock('../src/store/preferences', () => ({ preferencesUtil: {} }));

const { allowedCorsOrigin } = require('../src/app/mock-server/mock-server');

describe('mock server CORS origin', () => {
  it('lets pages from this machine read the simulated responses', () => {
    expect(allowedCorsOrigin('http://localhost:5173')).toBe('http://localhost:5173');
    expect(allowedCorsOrigin('http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000');
    expect(allowedCorsOrigin('https://app.localhost')).toBe('https://app.localhost');
  });

  it('refuses every other origin', () => {
    expect(allowedCorsOrigin('https://docs.example.com')).toBe(false);
    expect(allowedCorsOrigin('null')).toBe(false);
    expect(allowedCorsOrigin('chrome-extension://abcdef')).toBe(false);
    expect(allowedCorsOrigin(undefined)).toBe(false);
  });
});
