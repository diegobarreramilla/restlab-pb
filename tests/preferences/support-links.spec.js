import { test, expect } from '../../playwright';

// RestLab has no documentation, issue tracker or social accounts of its own yet (docs/branding.md), so the
// Support tab links nowhere instead of sending people to another project.
test('Support tab says there is nothing to link to yet, and links to no other project', async ({ page }) => {
  await page.getByLabel('Open Preferences').click();
  await page.getByRole('tab', { name: 'Support' }).click();

  await expect(page.getByTestId('support-empty')).toBeVisible();
  await expect(page.getByRole('link', { name: /Twitter|GitHub|Discord|Report Issues|Documentation|LinkedIn/ })).toHaveCount(0);
});
