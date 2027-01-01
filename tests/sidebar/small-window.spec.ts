import { test, expect } from '../../playwright';
import { buildCommonLocators, createCollection, createRequest, setWindowContentSize, waitForReadyPage } from '../utils/page';

// The window size that GitHub's Macs give the app.
const SMALL_WINDOW = { width: 1024, height: 677 };

test('the collections list keeps room for its rows when the console opens in a small window', async ({ launchElectronApp, createTmpDir }) => {
  const app = await launchElectronApp();
  const page = await waitForReadyPage(app);
  const devTools = buildCommonLocators(page).devtools;
  const request = page.getByTestId('sidebar-collection-item-row').filter({ hasText: 'get-order' });
  const moduleNav = page.getByTestId('module-nav');

  await createCollection(page, 'small-window', await createTmpDir('small-window'));
  await createRequest(page, 'get-order', 'small-window');
  await setWindowContentSize(app, page, SMALL_WINDOW);

  await test.step('without the console every module shows', async () => {
    await expect.poll(() => moduleNav.evaluate((nav) => nav.scrollHeight - nav.clientHeight)).toBe(0);
  });

  await devTools.trigger().click();
  await expect(devTools.header()).toBeVisible();

  await test.step('a request can be clicked', async () => {
    await request.click({ timeout: 5000 });
  });

  await test.step('the last module is reached by scrolling the list of modules', async () => {
    const lastModule = moduleNav.getByRole('button').last();
    await lastModule.click({ timeout: 5000 });
    await expect(lastModule).toHaveClass(/active/);
  });
});
