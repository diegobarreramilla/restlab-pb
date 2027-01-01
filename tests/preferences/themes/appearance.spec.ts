import fs from 'fs';
import path from 'path';
import { closeElectronApp, expect, test } from '../../../playwright';
import { buildPreferencesLocators, openPreferences, selectPreferencesTab, waitForReadyPage } from '../../utils/page';

const rootStyle = (page, name: string) => page.evaluate((variable) =>
  getComputedStyle(document.documentElement).getPropertyValue(variable).trim(), name);

const savedAppearance = (userDataPath: string) => {
  const file = path.join(userDataPath, 'preferences.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).preferences?.appearance ?? {} : {};
};

const fontLoaded = (page, family: string) => page.evaluate(async (name) => {
  await document.fonts.ready;
  return [...document.fonts].some((face) => face.family.replace(/"/g, '') === name && face.status === 'loaded');
}, family);

const plexLoaded = (page) => fontLoaded(page, 'IBM Plex Sans');

test.describe('Appearance', () => {
  test.setTimeout(120000);

  test('font, density, radius and Mosaico apply at once and stay after a restart', async ({ launchElectronApp, createTmpDir }) => {
    const userDataPath = await createTmpDir('appearance');
    const app = await launchElectronApp({ userDataPath });
    const page = await waitForReadyPage(app);
    const { appearance } = buildPreferencesLocators(page);

    await openPreferences(page);
    await selectPreferencesTab(page, 'Themes');
    expect(await plexLoaded(page)).toBe(false);

    await test.step('Geist applies to the text and to the code letter', async () => {
      await appearance.font('geist').click();
      await expect.poll(() => rootStyle(page, '--ui-font')).toMatch(/^Geist/);
      await expect.poll(() => rootStyle(page, '--ui-mono')).toMatch(/^"Geist Mono"/);
      await expect.poll(() => fontLoaded(page, 'Geist')).toBe(true);
      expect(await plexLoaded(page)).toBe(false);
    });

    await test.step('IBM Plex Sans is loaded only once chosen', async () => {
      await appearance.font('plex').click();
      await expect.poll(() => rootStyle(page, '--ui-font')).toMatch(/^"IBM Plex Sans"/);
      await expect.poll(() => plexLoaded(page)).toBe(true);
    });

    await test.step('Compact density tightens rows and tabs', async () => {
      await appearance.density('compact').click();
      await expect.poll(() => rootStyle(page, '--density-row-height')).toBe('1.35rem');
    });

    await test.step('The corner radius rescales the theme', async () => {
      await appearance.radius().fill('2');
      await expect.poll(() => rootStyle(page, '--t-border-radius-base')).toBe('2px');
    });

    await test.step('Mosaico separates the panes', async () => {
      await appearance.mosaico().click();
      await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('mosaico'))).toBe(true);
      await expect.poll(() => rootStyle(page, '--pane-gap')).toBe('8px');
    });

    await closeElectronApp(app);

    await test.step('the choices are still applied after a restart', async () => {
      const restarted = await launchElectronApp({ userDataPath });
      const restartedPage = await waitForReadyPage(restarted);
      await expect.poll(() => rootStyle(restartedPage, '--ui-font')).toMatch(/^"IBM Plex Sans"/);
      await expect.poll(() => rootStyle(restartedPage, '--density-row-height')).toBe('1.35rem');
      await expect.poll(() => restartedPage.evaluate(() => document.documentElement.classList.contains('mosaico'))).toBe(true);
      await expect.poll(() => plexLoaded(restartedPage)).toBe(true);
      await closeElectronApp(restarted);
    });
  });

  test('a transparent window takes effect after a restart and lets the desktop show', async ({ launchElectronApp, createTmpDir }) => {
    const userDataPath = await createTmpDir('transparent-window');
    const app = await launchElectronApp({ userDataPath });
    const page = await waitForReadyPage(app);
    const { appearance } = buildPreferencesLocators(page);
    // The app keeps the window opaque when the system asks for less transparency, as GitHub's Macs do.
    test.skip(await app.evaluate(({ nativeTheme }) => nativeTheme.prefersReducedTransparency), 'the system reduces transparency');
    const windowTranslucent = (windowPage) => windowPage.evaluate(() => window.ipcRenderer.invoke('renderer:get-window-translucency'));

    await test.step('the setting is saved but the open window stays opaque', async () => {
      await openPreferences(page);
      await selectPreferencesTab(page, 'Themes');
      await appearance.transparentWindow().click();
      await appearance.windowOpacity().fill('80');
      await expect.poll(() => savedAppearance(userDataPath)).toMatchObject({ transparentWindow: true, windowOpacity: 80 });
      expect(await windowTranslucent(page)).toBe(false);
      expect(await rootStyle(page, '--t-bg')).not.toContain('color-mix');
      await closeElectronApp(app);
    });

    await test.step('after a restart the window is see-through at that opacity', async () => {
      const restarted = await launchElectronApp({ userDataPath });
      const restartedPage = await waitForReadyPage(restarted);
      expect(await windowTranslucent(restartedPage)).toBe(true);
      await expect.poll(() => rootStyle(restartedPage, '--t-bg')).toMatch(/^color-mix\(in srgb, .* 80%, transparent\)$/);
      await closeElectronApp(restarted);
    });
  });
});
