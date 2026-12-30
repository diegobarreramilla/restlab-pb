import React from 'react';
import fs from 'fs';
import path from 'path';
import { render } from '@testing-library/react';
import i18n from 'src/i18n';
import Trans from './index';

describe('Trans', () => {
  beforeAll(() => {
    i18n.addResource('en', 'translation', 'TEST.NAMED', 'Delete <strong>{{name}}</strong> & keep "{{other}}"?');
  });

  it('shows values exactly as written, even when they look like markup', () => {
    const { container } = render(
      <Trans i18nKey="TEST.NAMED" values={{ name: 'a<b>&amp;"c"', other: '<i>x</i>' }} components={{ strong: <strong /> }} />
    );
    expect(container.querySelector('strong').textContent).toBe('a<b>&amp;"c"');
    expect(container.textContent).toBe('Delete a<b>&amp;"c" & keep "<i>x</i>"?');
    expect(container.querySelector('i')).toBeNull();
  });

  it('is the Trans every screen uses', () => {
    const src = path.resolve(path.dirname(require.resolve('src/i18n')), '..');
    const offenders = [];
    const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.[jt]sx?$/.test(entry.name) && !full.includes(path.join('i18n', 'Trans'))
        && /import \{[^}]*\bTrans\b[^}]*\} from 'react-i18next'/.test(fs.readFileSync(full, 'utf8'))) offenders.push(path.relative(src, full));
    });
    walk(src);
    expect(offenders).toEqual([]);
  });
});
