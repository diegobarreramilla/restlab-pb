const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'default-location-'));
const mockPaths = { documents: path.join(base, 'Documents'), userData: path.join(base, 'routejay-data') };

jest.mock('electron', () => ({ app: { getPath: (name) => mockPaths[name] } }));
jest.mock('./user-data-path', () => ({ isPortable: jest.fn() }));

const { isPortable } = require('./user-data-path');
const { resolveDefaultLocation } = require('./default-location');

afterAll(() => fs.rmSync(base, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }));

describe('resolveDefaultLocation', () => {
  it('uses Documents/routejay in an installed copy', () => {
    isPortable.mockReturnValue(false);
    expect(resolveDefaultLocation()).toBe(path.join(mockPaths.documents, 'routejay'));
  });

  it('keeps collections inside the data folder of a portable copy', () => {
    isPortable.mockReturnValue(true);
    expect(resolveDefaultLocation()).toBe(path.join(mockPaths.userData, 'collections'));
  });
});
