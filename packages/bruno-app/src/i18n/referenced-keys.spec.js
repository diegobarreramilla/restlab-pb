const fs = require('fs');
const path = require('path');
const en = require('./translation/en').default;

// Every key the source names literally must exist in the translations, or the interface shows the
// bare key. A key used with `count` or `context` exists as its suffixed forms (KEY_one, KEY_FOLDER).
const SRC = path.dirname(path.dirname(require.resolve('./index.js')));
const KEY_REFERENCE = /(?:\bt\(|i18n\.t\(|i18nKey=|Key:\s*)\s*['"]([A-Z][A-Z0-9_]*\.[A-Z0-9_]+)['"]/g;

const sourceFiles = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'i18n' && entry.name !== 'node_modules') sourceFiles(full, out);
    } else if (/\.[jt]sx?$/.test(entry.name) && !/\.(spec|test|stories)\.[jt]sx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
};

describe('referenced translation keys', () => {
  it('names only keys that exist in the English translation', () => {
    const known = Object.entries(en).flatMap(([section, entries]) => Object.keys(entries).map((key) => `${section}.${key}`));
    const exists = (key) => known.some((name) => name === key || name.startsWith(`${key}_`));
    const missing = sourceFiles(SRC).flatMap((file) => {
      const source = fs.readFileSync(file, 'utf8');
      return [...source.matchAll(KEY_REFERENCE)]
        .map((match) => match[1])
        .filter((key) => !exists(key))
        .map((key) => `${path.relative(SRC, file)}: ${key}`);
    });
    expect(missing).toEqual([]);
  });
});
