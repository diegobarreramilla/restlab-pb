import fs from 'fs';
import path from 'path';
import { test, expect, closeElectronApp } from '../../../playwright';
import { createCollection, openCollectionSettings, waitForReadyPage } from '../../utils/page';
import { buildProjectRoutesLocators } from '../../utils/page/project-routes';
import { stubOpenDirectoryDialog } from '../../utils/stubs';

test.describe('Connecting a project with several backends', () => {
  test('asks which backend the collection calls and connects its container in the same step', async ({ launchElectronApp, createTmpDir }) => {
    const collectionsDir = await createTmpDir('connect-project-collections');
    const projectDir = path.join(await createTmpDir('connect-project-code'), 'shop');
    [['orders', 4101], ['users', 4102]].forEach(([name, port]) => {
      fs.mkdirSync(path.join(projectDir, name), { recursive: true });
      fs.writeFileSync(path.join(projectDir, name, 'package.json'), JSON.stringify({ dependencies: { express: '^4.18.0' } }));
      fs.writeFileSync(path.join(projectDir, name, 'app.js'), `const app = require('express')();\napp.get('/${name}/:id', one);\napp.listen(${port});\n`);
    });

    // An app of its own: the answer of Docker is replaced for as long as it runs.
    const app = await launchElectronApp();
    try {
      const page = await waitForReadyPage(app);
      const locators = buildProjectRoutesLocators(page);
      await app.evaluate(({ ipcMain }) => {
        ipcMain.removeHandler('renderer:server-logs:list-containers');
        ipcMain.handle('renderer:server-logs:list-containers', () => ({ containers: [{ name: 'shop-db-1', ports: [5432] }, { name: 'shop-users-1', ports: [4102] }] }));
      });

      await createCollection(page, 'shop', collectionsDir);
      await openCollectionSettings(page, 'shop');
      await stubOpenDirectoryDialog(app, [projectDir]);
      await locators.link().click();

      await test.step('Only the backend that a container answers for offers its logs', async () => {
        await locators.connectPart('orders').click();
        await expect(locators.connectContainer()).toBeHidden();
        await locators.connectPart('users').click();
        await expect(locators.connectContainer()).toContainText('shop-users-1');
      });

      await test.step('Confirming links the code of that backend and its logs', async () => {
        await locators.connectConfirm().click();
        await expect(locators.connectModal()).toBeHidden();
        await expect(locators.summary()).toContainText('users');
        await expect(page.getByText('container shop-users-1')).toBeVisible();
      });
    } finally {
      await closeElectronApp(app);
    }
  });
});
