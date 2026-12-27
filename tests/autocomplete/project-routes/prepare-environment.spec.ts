import fs from 'fs';
import path from 'path';
import { test, expect } from '../../../playwright';
import { closeAllCollections, createCollection, createRequest, openCollectionSettings } from '../../utils/page';
import { buildProjectRoutesLocators } from '../../utils/page/project-routes';
import { stubOpenDirectoryDialog } from '../../utils/stubs';

test.describe('Environment prepared from the code of a project', () => {
  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('proposes the address and the missing variables, and keeps a secret out of the file', async ({ page, electronApp, createTmpDir }) => {
    const collectionsDir = await createTmpDir('prepare-environment-collections');
    const projectDir = path.join(await createTmpDir('prepare-environment-code'), 'shop-api');
    fs.mkdirSync(projectDir);
    fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ dependencies: { express: '^4.18.0' } }));
    fs.writeFileSync(path.join(projectDir, 'app.js'), `const app = require('express')();\napp.get('/stores/:id', one);\napp.listen(process.env.PORT || 4100);\n`);
    fs.writeFileSync(path.join(projectDir, '.env.example'), 'STORE_ID=7\nAPI_KEY=changeme\n');
    fs.writeFileSync(path.join(projectDir, '.env'), 'PORT=5999\nAPI_KEY=never-read\n');
    const locators = buildProjectRoutesLocators(page);

    await createCollection(page, 'shop', collectionsDir);
    await createRequest(page, 'store', 'shop', { url: '{{baseUrl}}/stores/{{storeId}}?key={{apiKey}}' });
    await openCollectionSettings(page, 'shop');
    await stubOpenDirectoryDialog(electronApp, [projectDir]);
    await locators.link().click();

    await test.step('The proposal comes from the files a project shares', async () => {
      await expect(locators.prepareEnvironment()).toContainText('No environment defines baseUrl, storeId, and apiKey');
      await locators.prepareEnvironment().click();
      await expect(locators.environmentServer()).toHaveValue('http://localhost:4100');
      await expect(locators.environmentModal()).toContainText('app.js:3');
      await expect(locators.environmentModal()).not.toContainText('5999');
      await expect(locators.environmentVariable('storeId')).toHaveValue('7');
      await expect(locators.environmentVariable('apiKey')).toHaveValue('');
    });

    await test.step('Once created it is selected, and the notice goes away', async () => {
      await locators.environmentVariable('apiKey').fill('my-own-key');
      await locators.environmentCreate().click();
      await expect(locators.prepareEnvironment()).toBeHidden();
      await expect(page.locator('.current-environment')).toContainText('Local');
    });

    await test.step('The secret stays out of the environment file', async () => {
      const directory = path.join(collectionsDir, 'shop', 'environments');
      const [file] = fs.readdirSync(directory);
      const content = fs.readFileSync(path.join(directory, file), 'utf8');
      expect(content).toContain('http://localhost:4100');
      expect(content).toContain('apiKey');
      expect(content).not.toContain('my-own-key');
    });
  });
});
