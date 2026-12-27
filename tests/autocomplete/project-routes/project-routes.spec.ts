import fs from 'fs';
import path from 'path';
import { test, expect } from '../../../playwright';
import { closeAllCollections, createCollection, createRequest, openCollectionSettings, openRequest } from '../../utils/page';

const APP_SOURCE = `const express = require('express');
const usersRouter = require('./routes/users');

const app = express();
app.get('/health', (req, res) => res.send('ok'));
app.use('/api/users', usersRouter);
app.listen(3000);
`;

const USERS_SOURCE = `const router = require('express').Router();

router.get('/', list);
router.get('/:userId', one);

module.exports = router;
`;

test.describe('Route suggestions read from the code of a project', () => {
  test('a collection linked to a project folder suggests its routes, follows the code, and keeps them to itself', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(3 * 60 * 1000);
    const collectionsDir = await createTmpDir('project-routes-collections');
    const projectDir = path.join(await createTmpDir('project-routes-code'), 'shop-api');
    fs.mkdirSync(path.join(projectDir, 'src', 'routes'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ name: 'shop-api', dependencies: { express: '^4.18.0' } }));
    fs.writeFileSync(path.join(projectDir, 'src', 'app.js'), APP_SOURCE);
    fs.writeFileSync(path.join(projectDir, 'src', 'routes', 'users.js'), USERS_SOURCE);

    const urlEditor = page.getByTestId('request-url').locator('.CodeMirror');
    const suggestions = page.getByTestId('route-suggestion');
    const typeAtEnd = async (text: string) => {
      await urlEditor.click();
      await page.keyboard.press('End');
      await page.keyboard.type(text);
    };

    await createCollection(page, 'shop', collectionsDir);
    await createRequest(page, 'user', 'shop', { url: 'http://localhost:3000' });
    await createCollection(page, 'other', collectionsDir);
    await createRequest(page, 'unrelated', 'other', { url: 'http://localhost:3000' });

    await electronApp.evaluate(({ dialog }, folder) => {
      (dialog as any).originalShowOpenDialog = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, projectDir);

    try {
      await test.step('The URL bar offers to read the code, and choosing the folder brings its routes', async () => {
        await openRequest(page, 'shop', 'user', { persist: true });
        await typeAtEnd('/');
        await page.getByTestId('route-link-project').click();
        await expect(page.getByText('Found 3 routes in shop-api')).toBeVisible();
      });

      await test.step('The routes carry the prefix of where their router is mounted and say where they are written', async () => {
        await typeAtEnd('api');
        await expect(suggestions).toHaveCount(2);
        await expect(suggestions.filter({ hasText: '/api/users/:userId' })).toContainText('src/routes/users.js:4');
        await expect(page.getByTestId('route-link-project')).toHaveCount(0);
      });

      await test.step('A route added to the code is suggested without doing anything in the app', async () => {
        fs.writeFileSync(path.join(projectDir, 'src', 'routes', 'users.js'), USERS_SOURCE.replace('module.exports', `router.post('/:userId/invoices', create);\n\nmodule.exports`));
        await expect(async () => {
          await typeAtEnd('/');
          await page.keyboard.press('Backspace');
          await typeAtEnd('/');
          await expect(suggestions.filter({ hasText: '/api/users/:userId/invoices' })).toBeVisible({ timeout: 1000 });
          await page.keyboard.press('Escape');
          await page.keyboard.press('Backspace');
        }).toPass({ timeout: 20000 });

        await typeAtEnd('/users/');
        await suggestions.filter({ hasText: '/api/users/:userId/invoices' }).click();
        await expect(urlEditor).toContainText('http://localhost:3000/api/users/:userId/invoices');
        await expect(page.getByTestId('request-url').locator('..')).toContainText('POST');
      });

      await test.step('Another collection does not see them', async () => {
        await openRequest(page, 'other', 'unrelated', { persist: true });
        await typeAtEnd('/');
        await expect(page.getByTestId('route-link-project')).toBeVisible();
        await expect(suggestions).toHaveCount(0);
        await page.keyboard.press('Escape');
      });

      await test.step('The overview of the collection says where its routes come from, and can let go of the project', async () => {
        await openCollectionSettings(page, 'shop');
        await expect(page.getByTestId('project-routes-summary')).toHaveText('shop-api · 4 routes read from the code (Express)');

        await page.getByTestId('project-routes-toggle').click();
        await expect(page.getByTestId('project-routes-details')).toContainText(projectDir);

        await page.getByTestId('project-routes-unlink').click();
        await expect(page.getByTestId('project-routes-link')).toBeVisible();
      });
    } finally {
      await electronApp.evaluate(({ dialog }) => {
        dialog.showOpenDialog = (dialog as any).originalShowOpenDialog;
      });
      await closeAllCollections(page);
    }
  });
});
