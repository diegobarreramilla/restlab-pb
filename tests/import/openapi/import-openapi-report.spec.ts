import { test, expect } from '../../../playwright';
import * as path from 'path';
import { closeAllCollections, dismissImportIssuesToasts, importCollection } from '../../utils/page';
import { buildCommonLocators } from '../../utils/page/locators';

test.describe('Import OpenAPI with things it cannot carry over', () => {
  test.afterEach(async ({ page }) => {
    await dismissImportIssuesToasts(page);
    await closeAllCollections(page);
  });

  test('says what was left out, the way the Postman import does', async ({ page, createTmpDir, installFakeClipboard }) => {
    const specFile = path.resolve(__dirname, 'fixtures', 'openapi-with-import-issues.yaml');
    const locators = buildCommonLocators(page);
    const clipboard = await installFakeClipboard(page);

    await importCollection(page, specFile, await createTmpDir('openapi-import-report'), {
      expectedCollectionName: 'Import Report API',
      expectIssues: true
    });

    await test.step('The toast counts the operations imported and the warnings', async () => {
      await expect(locators.import.issuesToastTitle()).toContainText('1 of 1 items imported');
      await expect(locators.import.issuesToastTitle()).toContainText('2 warning(s)');
    });

    await test.step('Copying the issues gives the relative server and the body type kept', async () => {
      await locators.import.issuesToastCopyBtn().click();
      await expect.poll(() => clipboard.copiedText()).toContain('Server "/api/v3" is relative');
      await expect.poll(() => clipboard.copiedText()).toContain('Body accepted as application/json, application/xml; imported as application/json');
    });

    await test.step('The request was still imported', async () => {
      await expect(locators.sidebar.request('Add a pet')).toBeVisible();
    });
  });
});
