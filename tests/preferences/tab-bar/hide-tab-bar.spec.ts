import { test, expect } from '../../../playwright';
import { closeAllCollections, createCollection, createRequest, openRequest } from '../../utils/page';
import { buildCommonLocators } from '../../utils/page/locators';
import { buildPreferencesLocators, openPreferences, selectPreferencesTab } from '../../utils/page/preferences';

test.describe('Hide the tab bar', () => {
  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('hides the request tabs but keeps the collection bar, and shows them again', async ({ page, createTmpDir }) => {
    const locators = buildCommonLocators(page);
    const preferences = buildPreferencesLocators(page);

    await createCollection(page, 'tab-bar', await createTmpDir('tab-bar'));
    await createRequest(page, 'ping', 'tab-bar', { url: 'https://example.com' });
    await openRequest(page, 'tab-bar', 'ping');
    await expect(locators.tabs.tabBar()).toBeVisible();

    await test.step('Turn the tab bar off in Display', async () => {
      await openPreferences(page);
      await selectPreferencesTab(page, 'Display');
      await preferences.display.showTabBar().uncheck();
    });

    await test.step('The request opened from the sidebar shows without tabs, under the collection bar', async () => {
      await openRequest(page, 'tab-bar', 'ping');
      await expect(locators.tabs.tabBar()).toBeHidden();
      await expect(locators.tabs.collectionHeader()).toBeVisible();
    });

    await test.step('Turning it back on brings the tabs back', async () => {
      await openPreferences(page);
      await selectPreferencesTab(page, 'Display');
      await preferences.display.showTabBar().check();
      await openRequest(page, 'tab-bar', 'ping');
      await expect(locators.tabs.tabBar()).toBeVisible();
    });
  });
});
