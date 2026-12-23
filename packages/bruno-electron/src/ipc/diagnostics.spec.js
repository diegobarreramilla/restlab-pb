jest.mock('electron', () => ({ app: {}, ipcMain: { handle: jest.fn() } }));
jest.mock('electron-store', () => jest.fn());
jest.mock('../store/preferences', () => ({ getPreferences: jest.fn() }));

const { buildDiagnostics } = require('./diagnostics');

const base = {
  versions: { app: '1.0.0', electron: '43.8.4', chrome: '140.0', node: '24.1.0' },
  platform: 'linux',
  release: '6.8.0',
  arch: 'x64',
  locale: 'es-MX',
  env: { APPIMAGE: '/home/someone/Apps/restlab.AppImage' },
  portable: false,
  packaged: true
};

describe('buildDiagnostics', () => {
  it('lists versions, system and install kind', () => {
    const text = buildDiagnostics({ ...base, preferences: {} });
    expect(text).toContain('RestLab 1.0.0');
    expect(text).toContain('Electron 43.8.4');
    expect(text).toContain('System: linux 6.8.0 (x64) · locale es-MX');
    expect(text).toContain('Install: AppImage');
  });

  it('never includes values the user typed', () => {
    const preferences = {
      proxy: { source: 'manual', config: { hostname: 'proxy.secret-corp.example', auth: { username: 'alice', password: 'hunter2' } } },
      request: { customCaCertificate: { enabled: true, filePath: '/home/alice/ca.pem' }, clientCertificates: { certs: [{ domain: 'api.secret-corp.example', passphrase: 'p4ss' }] } },
      general: { defaultLocation: '/home/alice/private' },
      ai: { enabled: true, defaultModel: 'gpt-x', openaiCompatibleEndpoints: [{ baseURL: 'https://llm.secret-corp.example' }] }
    };
    const text = buildDiagnostics({ ...base, preferences });
    for (const secret of ['secret-corp', 'alice', 'hunter2', 'ca.pem', 'p4ss', 'private', 'gpt-x', '/home/someone']) {
      expect(text).not.toContain(secret);
    }
    expect(text).toContain('- proxy: manual');
    expect(text).toContain('- client certificates: 1');
    expect(text).toContain('- AI: on');
  });

  it('names portable copies and development runs', () => {
    expect(buildDiagnostics({ ...base, portable: true, preferences: {} })).toContain('Install: portable');
    expect(buildDiagnostics({ ...base, packaged: false, preferences: {} })).toContain('Install: development');
  });
});
