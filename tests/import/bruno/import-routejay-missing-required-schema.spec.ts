import { test, expect } from '../../../playwright';
import * as path from 'path';

test.describe('Import Routejay Collection - Missing Required Schema Fields', () => {
  test('Import Routejay collection missing required version field should fail', async ({ page }) => {
    const routejayFile = path.resolve(__dirname, 'fixtures', 'routejay-missing-required-fields.json');

    await page.getByTestId('collections-header-add-menu').click();
    await page.locator('.tippy-box .dropdown-item').filter({ hasText: 'Import collection' }).click();

    // Wait for import collection modal to be ready
    const importModal = page.getByRole('dialog');
    await importModal.waitFor({ state: 'visible' });
    await expect(importModal.locator('.routejay-modal-header-title')).toContainText('Import Collection');

    await page.setInputFiles('input[type="file"]', routejayFile);

    const errorMessage = page.getByText('Unsupported collection format').first();
    await expect(errorMessage).toBeVisible({ timeout: 10000 });

    // Cleanup: close any open modals
    await page.getByTestId('modal-close-button').click();
  });
});
