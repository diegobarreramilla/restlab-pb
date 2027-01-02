describe('electron-builder-config signing', () => {
  const env = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...env };
  });

  afterEach(() => {
    process.env = env;
  });

  it('treats an empty certificate as none, as GitHub gives a missing secret as an empty string', () => {
    process.env.CSC_LINK = '';
    process.env.CSC_KEY_PASSWORD = '';

    const config = require('../electron-builder-config');

    expect(process.env).not.toHaveProperty('CSC_LINK');
    expect(process.env).not.toHaveProperty('CSC_KEY_PASSWORD');
    expect(config.mac.identity).toBe('-');
  });

  it('keeps a certificate that was given', () => {
    process.env.CSC_LINK = 'certificate.p12';
    process.env.CSC_KEY_PASSWORD = 'secret';

    require('../electron-builder-config');

    expect(process.env.CSC_LINK).toBe('certificate.p12');
    expect(process.env.CSC_KEY_PASSWORD).toBe('secret');
  });
});

describe('electron-builder-config Electron version', () => {
  it('packages the installed Electron', () => {
    expect(require('../electron-builder-config').electronVersion).toBe(require('electron/package.json').version);
  });
});
