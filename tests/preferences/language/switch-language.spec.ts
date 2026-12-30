import { test, expect } from '../../../playwright';
import { buildPreferencesLocators, openPreferences, selectPreferencesTab } from '../../utils/page/preferences';
import { applicationMenuLabels } from '../../utils/app-menu';

test.describe('Interface language', () => {
  test.afterEach(async ({ page }) => {
    // The preference lives in the app the worker shares; put English back even if a step failed.
    const preferences = buildPreferencesLocators(page);
    await openPreferences(page);
    await preferences.tabByKey('display').click();
    await preferences.display.language().selectOption('en');
  });

  test('shows Routejay in Spanish when Spanish is chosen, and in English again after', async ({ page, electronApp }) => {
    const preferences = buildPreferencesLocators(page);

    await test.step('Choose Español in Display', async () => {
      await openPreferences(page);
      await selectPreferencesTab(page, 'Display');
      await preferences.display.language().selectOption('es');
    });

    await test.step('The tabs and the Privacy settings read in Spanish', async () => {
      await expect(preferences.tab('Pantalla')).toBeVisible();
      await selectPreferencesTab(page, 'General');
      await expect(preferences.groupTitle('Privacidad')).toBeVisible();
      await expect(preferences.privacyDataLivesTitle()).toHaveText('Dónde están tus datos');
    });

    await test.step('The application menu reads in Spanish too', async () => {
      await expect.poll(() => applicationMenuLabels(electronApp)).toEqual(expect.arrayContaining(['Colección', 'Edición', 'Ver', 'Ayuda']));
    });

    await test.step('Back to English', async () => {
      await selectPreferencesTab(page, 'Pantalla');
      await preferences.display.language().selectOption('en');
      await selectPreferencesTab(page, 'General');
      await expect(preferences.groupTitle('Privacy')).toBeVisible();
      await expect.poll(() => applicationMenuLabels(electronApp)).toEqual(expect.arrayContaining(['Collection', 'Edit', 'View', 'Help']));
    });
  });
});
