import fs from 'fs';
import path from 'path';
import { getContrast } from 'polished';
import { deriveThemeFile } from 'themes/derive';
import { validateThemeFile } from 'themes/import';

// The theme catalog lives in the repository, outside the app, and is downloaded only when the user asks for it.
// Jest runs from packages/routejay-app.
const CATALOG = path.resolve(process.cwd(), '../../themes-catalog');
const FREE_LICENSES = ['MIT', 'Apache-2.0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause'];

const index = JSON.parse(fs.readFileSync(path.join(CATALOG, 'index.json'), 'utf8'));

describe('the theme catalog', () => {
  it('lists every theme file once, and nothing else', () => {
    const listed = index.themes.map((entry) => entry.file).sort();
    const files = fs.readdirSync(CATALOG).filter((name) => name !== 'index.json').sort();
    expect(index.version).toBe(1);
    expect(listed).toEqual(files);
    expect(new Set(index.themes.map((entry) => entry.id)).size).toBe(index.themes.length);
  });

  describe.each(index.themes.map((entry) => [entry.id, entry]))('%s', (id, entry) => {
    const file = JSON.parse(fs.readFileSync(path.join(CATALOG, entry.file), 'utf8'));
    const theme = deriveThemeFile(file);

    it('is a theme Routejay accepts, under a free licence, named as the index says', () => {
      expect(validateThemeFile(file)).toEqual([]);
      expect(entry.file).toBe(`${id}.json`);
      expect(FREE_LICENSES).toContain(entry.license);
      expect(file).toMatchObject({ name: entry.name, mode: entry.mode, license: entry.license });
      expect(entry.source).toEqual(expect.any(String));
    });

    it('gives body text, muted text and links at least 4.5:1 against the background', () => {
      expect(getContrast(theme.text, theme.bg)).toBeGreaterThanOrEqual(4.5);
      expect(getContrast(theme.colors.text.muted, theme.bg)).toBeGreaterThanOrEqual(4.5);
      expect(getContrast(theme.textLink, theme.bg)).toBeGreaterThanOrEqual(4.5);
    });
  });
});
