import fs from 'fs';
import path from 'path';
import { closeElectronApp, expect, test } from '../../../playwright';
import {
  buildPreferencesLocators,
  openPreferences,
  selectPreferencesTab,
  serveThemeCatalogFrom,
  waitForReadyPage
} from '../../utils/page';

const CATALOG = path.resolve(__dirname, '../../../themes-catalog');

test.describe('Theme catalog and retired themes', () => {
  test.setTimeout(120000);

  test('the catalog is downloaded only when opened, and installs a theme', async ({ launchElectronApp, createTmpDir }) => {
    const userDataPath = await createTmpDir('theme-catalog');
    const app = await launchElectronApp({ userDataPath });
    const page = await waitForReadyPage(app);
    const { themes } = buildPreferencesLocators(page);
    await serveThemeCatalogFrom(app, CATALOG);

    await openPreferences(page);
    await selectPreferencesTab(page, 'Themes');
    await themes.mode('Dark').click();
    expect(await app.evaluate(() => (globalThis as any).__themeCatalogRequests)).toBe(0);

    await themes.catalogOpen().click();
    await expect(themes.catalogEntry('kanagawa-wave')).toBeVisible();
    await themes.catalogInstall('kanagawa-wave').click();

    await expect(themes.variant('kanagawa-wave')).toHaveClass(/selected/);
    await expect(themes.catalogEntry('kanagawa-wave')).toContainText('Installed');
    expect(fs.existsSync(path.join(userDataPath, 'themes', 'kanagawa-wave.json'))).toBe(true);
    await closeElectronApp(app);
  });

  test('someone with a retired theme selected keeps it as their own', async ({ launchElectronApp, createTmpDir }) => {
    const userDataPath = await createTmpDir('retired-theme');
    const app = await launchElectronApp({ userDataPath });
    const page = await waitForReadyPage(app);
    await page.evaluate(() => {
      localStorage.setItem('routejay.theme', JSON.stringify('dark'));
      localStorage.setItem('routejay.themeVariantDark', JSON.stringify('cyberdream-dark'));
    });
    await closeElectronApp(app);

    const restarted = await launchElectronApp({ userDataPath });
    const restartedPage = await waitForReadyPage(restarted);
    await expect.poll(() => fs.existsSync(path.join(userDataPath, 'themes', 'cyberdream-dark.json'))).toBe(true);

    await openPreferences(restartedPage);
    await selectPreferencesTab(restartedPage, 'Themes');
    await expect(buildPreferencesLocators(restartedPage).themes.variant('cyberdream-dark')).toHaveClass(/selected/);
    await closeElectronApp(restarted);
  });
});
