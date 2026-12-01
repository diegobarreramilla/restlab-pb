import { test, expect } from '../../playwright';

const REPOSITORY_URL = 'https://github.com/diegobarreramilla/restlab';

// The Support tab links only to RestLab's own places (docs/branding.md), never to another project.
test('Support tab links to RestLab documentation, issues and source code only', async ({ page }) => {
  await page.getByLabel('Open Preferences').click();
  await page.getByRole('tab', { name: 'Support' }).click();

  await expect(page.getByTestId('support-empty')).toHaveCount(0);
  await expect(page.getByTestId('support-documentation')).toHaveAttribute('href', `${REPOSITORY_URL}/tree/main/docs/guide`);
  await expect(page.getByTestId('support-report-issues')).toHaveAttribute('href', `${REPOSITORY_URL}/issues`);
  await expect(page.getByTestId('support-github')).toHaveAttribute('href', REPOSITORY_URL);

  const hrefs = await page.locator('[data-testid^="support-"][href]').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  expect(hrefs).toHaveLength(3);
  for (const href of hrefs) {
    expect(href.startsWith(REPOSITORY_URL)).toBe(true);
  }
});
