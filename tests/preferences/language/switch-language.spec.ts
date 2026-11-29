import { test, expect } from '../../../playwright';
import { buildPreferencesLocators, openPreferences, selectPreferencesTab } from '../../utils/page/preferences';

test.describe('Interface language', () => {
  test('shows RestLab in Spanish when Spanish is chosen, and in English again after', async ({ page }) => {
    const preferences = buildPreferencesLocators(page);

    await test.step('Choose Español in Display', async () => {
      await openPreferences(page);
      await selectPreferencesTab(page, 'Display');
      await preferences.display.language().selectOption('es');
    });

    await test.step('The Privacy settings read in Spanish', async () => {
      await selectPreferencesTab(page, 'General');
      await expect(preferences.groupTitle('Privacidad')).toBeVisible();
      await expect(page.getByText('Dónde están tus datos')).toBeVisible();
    });

    await test.step('Back to English', async () => {
      await selectPreferencesTab(page, 'Display');
      await preferences.display.language().selectOption('en');
      await selectPreferencesTab(page, 'General');
      await expect(preferences.groupTitle('Privacy')).toBeVisible();
    });
  });
});
