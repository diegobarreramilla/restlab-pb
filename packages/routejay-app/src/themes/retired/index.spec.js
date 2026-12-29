import themes, { RETIRED_THEME_IDS } from 'themes/index';
import { retiredThemes } from './index';

describe('retired themes', () => {
  it('are every theme the app used to ship and no longer does', () => {
    expect(Object.keys(retiredThemes).sort()).toEqual([...RETIRED_THEME_IDS].sort());
    RETIRED_THEME_IDS.forEach((id) => expect(themes[id]).toBeUndefined());
  });
});
