import { execFileSync } from 'child_process';
import { test, expect, closeElectronApp } from '../../playwright';
import { createCollection, waitForReadyPage } from '../utils/page';
import { buildTitleBarLocators } from '../utils/page/title-bar';
import { buildStatusBarLocators } from '../utils/page/status-bar';
import { buildCommandPaletteLocators } from '../utils/page/command-palette';
import { buildPreferencesLocators } from '../utils/page/preferences';
import { buildSidebarLocators } from '../utils/page/sidebar';

// The shell around the work area: the title bar with words in place of icons, the status bar in segments
// and the sidebar footer. A fresh app, so nothing another spec left open gets in the way.
test.describe('App shell', () => {
  test('title bar words, status bar segments and a quiet sidebar footer', async ({ launchElectronApp, createTmpDir }) => {
    const userDataPath = await createTmpDir('app-shell-user-data');
    const repositoryPath = await createTmpDir('app-shell-repository');
    execFileSync('git', ['init', '-q', '-b', 'shell-branch'], { cwd: repositoryPath });

    const app = await launchElectronApp({ userDataPath });
    try {
      const page = await waitForReadyPage(app);
      const titleBar = buildTitleBarLocators(page);
      const statusBar = buildStatusBarLocators(page);

      await test.step('The wordmark is the Home button', async () => {
        await expect(titleBar.wordmark()).toHaveText('restlab');
      });

      await test.step('«Go to…» opens the search and palette', async () => {
        const palette = buildCommandPaletteLocators(page);
        await titleBar.goTo().click();
        await expect(palette.input()).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(palette.input()).toBeHidden();
      });

      await test.step('«Appearance» opens the themes and leads to the rest of the settings', async () => {
        await titleBar.appearance().click();
        await expect(titleBar.themeMenu()).toBeVisible();
        await titleBar.moreAppearanceSettings().click();
        await expect(titleBar.themeMenu()).toBeHidden();
        await expect(buildPreferencesLocators(page).tab('Themes')).toHaveAttribute('aria-selected', 'true');
      });

      await test.step('A collection in a git repository shows its branch and its environment', async () => {
        await createCollection(page, 'shell-collection', repositoryPath);
        await expect(statusBar.branch()).toHaveText('shell-branch');
        await expect(statusBar.environment()).toHaveText('No environment');
        // The suite's profile predates the appearance block, so it keeps the earlier, classic look.
        await expect(statusBar.theme()).toHaveText('Grafito · Classic');
        await expect(statusBar.strictNetwork()).toHaveCount(0);
      });

      await test.step('The sidebar footer takes no room without a project or an OpenAPI description', async () => {
        await expect(buildSidebarLocators(page).footer()).toHaveCount(0);
      });
    } finally {
      await closeElectronApp(app);
    }
  });
});
