import path from 'path';
import { test, expect, closeElectronApp } from '../../playwright';
import { waitForReadyPage } from '../utils/page';
import { buildMockServerLocators } from '../utils/page/mock-server';
import { buildTitleBarLocators } from '../utils/page/title-bar';
import { openPreferences, selectPreferencesTab } from '../utils/page/preferences';

// The suite shows hidden features (RESTLAB_SHOW_HIDDEN_FEATURES in playwright/index.ts); this spec turns that
// off to check the app as it ships: no mock servers, even for a profile that had them on.
test.describe('Mock servers hidden in RestLab', () => {
  test('a profile with mock servers on shows no trace of them', async ({ launchElectronApp, collectionFixturePath, createTmpDir }) => {
    const userDataPath = await createTmpDir('mock-server-hidden');
    const app = await launchElectronApp({
      initUserDataPath: path.join(__dirname, 'init-user-data'),
      userDataPath,
      templateVars: { collectionPath: collectionFixturePath! },
      dotEnv: { RESTLAB_SHOW_HIDDEN_FEATURES: 'false' }
    });

    try {
      const page = await waitForReadyPage(app);
      const titleBar = buildTitleBarLocators(page);
      const ms = buildMockServerLocators(page);

      await test.step('No Simulator module and no Mock Servers section', async () => {
        await expect(titleBar.moduleNavItem('requests')).toBeVisible();
        await expect(titleBar.moduleNavItem('simulator')).toHaveCount(0);
        await expect(ms.sidebarSection()).toHaveCount(0);
      });

      await test.step('Preferences › Beta has no Mock Server toggle', async () => {
        await openPreferences(page);
        await selectPreferencesTab(page, 'Beta');
        await expect(ms.betaFeatureRow('grpc-scripting')).toBeVisible();
        await expect(ms.betaFeatureRow('mock-server')).toHaveCount(0);
        await expect(ms.betaToggle()).toHaveCount(0);
      });

      await test.step('The main process refuses to start a mock server', async () => {
        const result = await page.evaluate(() => window.ipcRenderer.invoke('renderer:mock-server-start', {}));
        expect(result).toEqual({ success: false, error: 'Mock servers are not available in this version of RestLab.' });
      });
    } finally {
      await closeElectronApp(app);
    }
  });
});
