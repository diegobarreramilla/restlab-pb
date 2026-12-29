const fs = require('fs');
const { auditSource, auditPhrases, countsOf, BASELINE } = require('../../scripts/i18n-audit');

// Interface text must go through i18n (see .claude/rules/conventions.md). The baseline holds the
// files that still have English written into them; its counts can only go down until it is empty.
describe('hard-coded interface text', () => {
  const current = countsOf(auditSource());
  const baseline = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  const hint = 'Run `node packages/routejay-app/scripts/i18n-audit.js <file>` to list the texts.';

  it('adds no hard-coded text: new strings go through t() with keys in every language', () => {
    const grown = Object.entries(current)
      .filter(([file, count]) => count > (baseline[file] || 0))
      .map(([file, count]) => `${file}: ${baseline[file] || 0} -> ${count}`);
    expect({ grown, hint }).toEqual({ grown: [], hint });
  });

  it('leaves no English sentence in helpers, fallbacks and maps', () => {
    expect(auditPhrases()).toEqual([]);
  });

  it('keeps the baseline tight once texts are translated', () => {
    const shrunk = Object.entries(baseline)
      .filter(([file, count]) => (current[file] || 0) < count)
      .map(([file, count]) => `${file}: ${count} -> ${current[file] || 0}`);
    const update = 'Run `node packages/routejay-app/scripts/i18n-audit.js --write-baseline` to lower the baseline.';
    expect({ shrunk, update }).toEqual({ shrunk: [], update });
  });
});
