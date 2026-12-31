const { describe, it, expect, beforeEach, afterEach } = require('@jest/globals');

jest.mock('@routejay/requests', () => ({ configureHybridTlsDefaults: jest.fn() }));
jest.mock('../src', () => ({ run: jest.fn() }));

const VARIABLE = 'NoDefaultCurrentDirectoryInExePath';

describe('the routejay command', () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
  const originalValue = process.env[VARIABLE];

  const start = (platform) => {
    Object.defineProperty(process, 'platform', { ...originalPlatform, value: platform });
    jest.isolateModules(() => require('../bin/routejay'));
  };

  beforeEach(() => {
    delete process.env[VARIABLE];
  });

  afterEach(() => {
    Object.defineProperty(process, 'platform', originalPlatform);
    if (originalValue === undefined) delete process.env[VARIABLE];
    else process.env[VARIABLE] = originalValue;
  });

  it('applies the Windows setting on Windows', () => {
    start('win32');
    expect(process.env[VARIABLE]).toBe('1');
  });

  it('leaves the environment alone elsewhere', () => {
    start('linux');
    expect(process.env[VARIABLE]).toBeUndefined();
  });
});
