import * as fs from 'fs';
import * as path from 'path';
import { expect, test } from '../../../playwright';
import { closeAllCollections, importCollection } from '../../utils/page';

const readAll = (dir: string): string =>
  fs.readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => fs.readFileSync(path.join(entry.parentPath, entry.name), 'utf8'))
    .join('\n');

test.describe('Import a browser recording (HAR)', () => {
  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('brings the API calls and leaves every credential out of the disk', async ({ page, createTmpDir }) => {
    const location = await createTmpDir('har-import');
    await importCollection(page, path.resolve(__dirname, 'fixtures', 'chrome.har'), location, { expectedCollectionName: 'api.shop.example' });

    await test.step('Only the API calls are there, once each', async () => {
      await expect(page.locator('.collection-item-name').filter({ hasText: 'POST /login' })).toBeVisible();
      await expect(page.locator('.collection-item-name').filter({ hasText: 'GET /orders' })).toHaveCount(1);
      await expect(page.locator('.collection-item-name')).toHaveCount(2);
    });

    await test.step('The notice says which variables to fill in', async () => {
      await expect(page.getByTestId('import-issues-notices')).toContainText('password, token, cookie');
      await expect(page.getByTestId('import-issues-report-btn')).toHaveCount(0);
      await page.getByTestId('import-issues-toast-close').click();
    });

    await test.step('The files hold variables in place of the session', async () => {
      const saved = readAll(location);
      expect(saved).toContain('{{baseUrl}}/orders?page=1');
      expect(saved).toContain('{{password}}');
      expect(saved).not.toMatch(/recorded-(session|password)/);
    });
  });
});
