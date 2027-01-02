// Geist and Mosaico are the default look for a new install; whoever already had preferences keeps the look they had.
const mockSaved = {};

jest.mock('electron-store', () =>
  ({ default: jest.fn(() => ({
    get: jest.fn((key, fallback) => (key in mockSaved ? JSON.parse(JSON.stringify(mockSaved[key])) : fallback)),
    set: jest.fn((key, value) => {
      mockSaved[key] = JSON.parse(JSON.stringify(value));
    })
  })) })
);

const { getPreferences } = require('./preferences');

describe('the default appearance', () => {
  beforeEach(() => {
    delete mockSaved.preferences;
  });

  it('is Geist with Mosaico for a new install', () => {
    expect(getPreferences().appearance).toMatchObject({ interfaceFont: 'geist', mosaico: true, paneGap: 8, radius: 10 });
  });

  it('stays the earlier one for whoever had preferences without an appearance block', () => {
    mockSaved.preferences = { display: { language: 'en' } };
    expect(getPreferences().appearance).toMatchObject({ interfaceFont: 'inter', mosaico: false, paneGap: 4, radius: 6 });
    expect(mockSaved.preferences.appearance).toMatchObject({ interfaceFont: 'inter', mosaico: false });
  });

  it('leaves an appearance someone chose alone', () => {
    mockSaved.preferences = { appearance: { interfaceFont: 'system', mosaico: true, paneGap: 12, radius: 0 } };
    expect(getPreferences().appearance).toMatchObject({ interfaceFont: 'system', mosaico: true, paneGap: 12, radius: 0 });
  });
});
