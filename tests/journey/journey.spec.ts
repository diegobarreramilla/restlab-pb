import { expect, test } from '../../playwright';
import { openCollection, openRequest, selectEnvironment } from '../utils/page';
import { buildTitleBarLocators } from '../utils/page/title-bar';

const COLLECTION = 'journey-shop';

test.describe('Journey', () => {
  test('sends the steps a request needs, in order, and shows them joined in the Journey module', async ({ pageWithUserData: page }) => {
    const titleBar = buildTitleBarLocators(page);
    const stations = page.getByTestId('thread-station');
    const cards = page.getByTestId('journey-card');

    await openCollection(page, COLLECTION);
    await openRequest(page, COLLECTION, 'Get order', { persist: true });

    await test.step('Without an environment it says what is missing', async () => {
      await expect(page.getByTestId('thread-values')).toHaveText('1 value missing');
    });

    await selectEnvironment(page, 'Local');

    await test.step('The thread shows where the values come from', async () => {
      await expect(page.getByTestId('thread-source')).toContainText('Local');
      await expect(stations).toHaveCount(3);
      await expect(stations.nth(0)).toContainText('Log in');
      await expect(stations.nth(1)).toContainText('Create order');
      await expect(stations.nth(2)).toContainText('Get order');
    });

    await test.step('One button sends the three steps', async () => {
      await page.getByTestId('thread-send').click();
      for (const position of [0, 1, 2]) {
        await expect(stations.nth(position)).toContainText('200');
      }
      await expect(page.getByTestId('response-pane')).toContainText('42');
    });

    await test.step('The values name the response each one comes from', async () => {
      await page.getByTestId('thread-values').click();
      const row = page.getByTestId('thread-values-table').getByRole('row').filter({ hasText: 'orderId' });
      await expect(row).toContainText('42');
      await row.getByRole('button', { name: 'The response of Create order' }).click();
      await expect(page.locator('.request-tab.active')).toContainText('Create order');
    });

    await test.step('The module joins them and opens a request', async () => {
      await titleBar.moduleNavItem('journey').click();
      await expect(titleBar.moduleNavItem('journey')).toHaveAttribute('aria-current', 'page');
      await expect(cards).toHaveCount(5);
      await cards.filter({ hasText: 'Get order' }).click();
      await expect(page.getByTestId('journey-details')).toContainText('orderId');
      await page.getByTestId('journey-open').click();
      await expect(page.locator('.request-tab.active')).toContainText('Get order');
    });
  });

  test('stops at the step that fails and does not send the next one', async ({ pageWithUserData: page }) => {
    await openCollection(page, COLLECTION);
    await openRequest(page, COLLECTION, 'After broken', { persist: true });
    await selectEnvironment(page, 'Local');
    await page.getByTestId('thread-send').click();

    await expect(page.getByText('It stopped at “Broken”: 404')).toBeVisible();
    await expect(page.getByTestId('thread-station').nth(1)).not.toContainText('200');
  });

  test('the modules stay at hand with the sidebar hidden', async ({ pageWithUserData: page }) => {
    const titleBar = buildTitleBarLocators(page);
    await openCollection(page, COLLECTION);
    await openRequest(page, COLLECTION, 'Ping', { persist: true });
    await expect(page.getByTestId('thread')).toHaveCount(0);

    await page.getByTestId('toggle-sidebar-button').click();
    await expect(page.getByTestId('app-titlebar').getByTestId('module-nav')).toBeVisible();
    await titleBar.moduleNavItem('environments').click();
    await expect(titleBar.moduleNavItem('environments')).toHaveAttribute('aria-current', 'page');
    await page.getByTestId('toggle-sidebar-button').click();
    await expect(page.getByTestId('sidebar').getByTestId('module-nav')).toBeVisible();
  });
});
