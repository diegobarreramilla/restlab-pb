import path from 'path';
import { closeElectronApp, expect, test } from '../../../playwright';
import {
  buildPreferencesLocators,
  importThemeFromDialog,
  openPreferences,
  selectPreferencesTab,
  waitForReadyPage
} from '../../utils/page';

const fixture = (name: string) => path.resolve(__dirname, 'fixtures', name);

const pageBackground = (page) => page.evaluate(() =>
  getComputedStyle(document.documentElement).getPropertyValue('--t-bg').trim());

test.describe('Importing themes', () => {
  test.setTimeout(120000);

  test('an Omarchy folder and a base16 file become themes that stay after a restart', async ({ launchElectronApp, createTmpDir }) => {
    const userDataPath = await createTmpDir('theme-import');
    const app = await launchElectronApp({ userDataPath });
    const page = await waitForReadyPage(app);
    const { themes } = buildPreferencesLocators(page);

    await openPreferences(page);
    await selectPreferencesTab(page, 'Themes');

    await test.step('A new install starts on Grafito', async () => {
      await expect(themes.variant('grafito')).toHaveClass(/selected/);
    });
    await themes.mode('Dark').click();

    await test.step('Importing a dark theme selects it for dark mode', async () => {
      await importThemeFromDialog(page, app, 'omarchy', fixture('tokyo-night'));
      await expect(themes.variant('tokyo-night')).toHaveClass(/selected/);
      await expect.poll(() => pageBackground(page)).toBe('#1a1b26');
    });

    await test.step('Importing a light theme lists it among the light ones', async () => {
      await importThemeFromDialog(page, app, 'file', fixture('paper-light.yaml'));
      await themes.mode('Light').click();
      await expect(themes.variant('paper-light')).toHaveClass(/selected/);
      await expect.poll(() => pageBackground(page)).toBe('#f8f6f1');
      await themes.mode('Dark').click();
    });

    await closeElectronApp(app);

    const restarted = await launchElectronApp({ userDataPath });
    const restartedPage = await waitForReadyPage(restarted);
    const restartedThemes = buildPreferencesLocators(restartedPage).themes;
    await expect.poll(() => pageBackground(restartedPage)).toBe('#1a1b26');

    await openPreferences(restartedPage);
    await selectPreferencesTab(restartedPage, 'Themes');

    await test.step('Removing the selected theme goes back to the default one', async () => {
      await restartedThemes.remove('tokyo-night').click();
      await expect(restartedThemes.variant('tokyo-night')).toHaveCount(0);
      await expect(restartedThemes.variant('grafito')).toHaveClass(/selected/);
    });
    await closeElectronApp(restarted);
  });
});
