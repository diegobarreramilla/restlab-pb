import fs from 'fs';
import path from 'path';
import { test, expect } from '../../../playwright';
import { buildCommonLocators, closeAllCollections, createRequest, openCollectionSettings, openRequest } from '../../utils/page';

const APP_SOURCE = `const express = require('express');
const app = express();
app.get('/api/users', list);
app.get('/api/users/:userId', one);
app.listen(3000);
`;

test.describe('Linking the project code while creating a collection', () => {
  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('the create dialog takes the project folder, the new collection suggests its routes, and the overview explains linking', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(2 * 60 * 1000);
    const collectionsDir = await createTmpDir('create-project-collections');
    const projectDir = path.join(await createTmpDir('create-project-code'), 'shop-api');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ name: 'shop-api', dependencies: { express: '^4.18.0' } }));
    fs.writeFileSync(path.join(projectDir, 'app.js'), APP_SOURCE);

    const { plusMenu, createCollectionModal } = buildCommonLocators(page);

    await electronApp.evaluate(({ dialog }, folder) => {
      (dialog as any).originalShowOpenDialog = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, projectDir);

    try {
      await test.step('Create collection in the sidebar opens the full dialog, with the project folder and what it gives', async () => {
        await plusMenu.button().click();
        await plusMenu.createCollection().click();
        await expect(createCollectionModal.root()).toBeVisible();
        await expect(createCollectionModal.projectBenefits()).toContainText('suggests them as you type a URL');
      });

      await test.step('The project folder is chosen next to the name and the location', async () => {
        const locationInput = createCollectionModal.location();
        await locationInput.evaluate((el, value) => {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
          setter?.call(el, value);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }, collectionsDir);
        await createCollectionModal.name().fill('storefront');
        await createCollectionModal.projectBrowse().click();
        await expect(createCollectionModal.projectInput()).toHaveValue(projectDir);
      });

      await test.step('Creating it links the project and says how many routes were read', async () => {
        await createCollectionModal.createButton().click();
        await expect(createCollectionModal.root()).toBeHidden();
        await expect(page.getByText('Found 2 routes in shop-api')).toBeVisible();
      });

      await test.step('A request of the new collection suggests the routes of the code', async () => {
        await createRequest(page, 'user', 'storefront', { url: 'http://localhost:3000' });
        await openRequest(page, 'storefront', 'user', { persist: true });
        const urlEditor = page.getByTestId('request-url').locator('.CodeMirror');
        await urlEditor.click();
        await page.keyboard.press('End');
        await page.keyboard.type('/api');
        await expect(page.getByTestId('route-suggestion')).toHaveCount(2);
        await page.keyboard.press('Escape');
      });

      await test.step('Unlinked, the overview shows linking as a block of its own that explains itself on hover', async () => {
        await openCollectionSettings(page, 'storefront');
        await page.getByTestId('project-routes-toggle').click();
        await page.getByTestId('project-routes-unlink').click();
        const link = page.getByTestId('project-routes-link');
        await expect(link).toContainText('Choose folder…');
        await link.hover();
        await expect(page.getByTestId('project-routes-link-tooltip')).toContainText('Nothing in the project is run or changed');
      });
    } finally {
      await electronApp.evaluate(({ dialog }) => {
        dialog.showOpenDialog = (dialog as any).originalShowOpenDialog;
      });
    }
  });
});
