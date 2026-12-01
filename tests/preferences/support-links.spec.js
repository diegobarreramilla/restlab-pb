import { test, expect } from '../../playwright';
import { buildPreferencesLocators, openPreferences, selectPreferencesTab } from '../utils/page/preferences';

const REPOSITORY_URL = 'https://github.com/diegobarreramilla/restlab';

// The Support tab links only to RestLab's own places (docs/branding.md), never to another project.
test('Support tab links to RestLab documentation, issues and source code only', async ({ page }) => {
  const preferences = buildPreferencesLocators(page);

  await openPreferences(page);
  await selectPreferencesTab(page, 'Support');

  await test.step('Each Support link leads to RestLab', async () => {
    await expect(preferences.support.emptyNote()).toHaveCount(0);
    await expect(preferences.support.link('documentation')).toHaveAttribute('href', `${REPOSITORY_URL}/tree/main/docs/guide`);
    await expect(preferences.support.link('report-issues')).toHaveAttribute('href', `${REPOSITORY_URL}/issues`);
    await expect(preferences.support.link('github')).toHaveAttribute('href', REPOSITORY_URL);
  });

  await test.step('The panel holds no other link', async () => {
    const hrefs = await preferences.support.panel().getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    expect(hrefs.sort()).toEqual([REPOSITORY_URL, `${REPOSITORY_URL}/issues`, `${REPOSITORY_URL}/tree/main/docs/guide`].sort());
  });
});
