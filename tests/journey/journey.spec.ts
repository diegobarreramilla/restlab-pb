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

  test('takes a path to the runner, with only its steps and in order, and to a command', async ({ pageWithUserData: page }) => {
    await openCollection(page, COLLECTION);
    await openRequest(page, COLLECTION, 'Get order', { persist: true });
    await selectEnvironment(page, 'Local');
    await buildTitleBarLocators(page).moduleNavItem('journey').click();
    await page.getByTestId('journey-card').filter({ hasText: 'Get order' }).click();

    await test.step('The command names the files in order and the environment', async () => {
      await page.getByTestId('journey-copy-command').click();
      await expect(page.getByText('Command copied. Run it in the folder of the collection.')).toBeVisible();
      const command = await page.evaluate(() => navigator.clipboard.readText());
      expect(command.replace(/["']/g, '')).toBe('routejay run Log in.bru Create order.bru Get order.bru --env Local');
    });

    await test.step('The runner opens with only those steps and runs them in order', async () => {
      await page.getByTestId('journey-open-runner').click();
      const chosen = page.getByTestId('runner-request-item').and(page.locator('.is-selected'));
      await expect(chosen).toHaveCount(3);
      await expect(chosen.nth(0)).toContainText('Log in');
      await expect(chosen.nth(1)).toContainText('Create order');
      await expect(chosen.nth(2)).toContainText('Get order');
      await page.getByTestId('runner-run-button').click();
      const results = page.getByTestId('runner-result-item');
      await expect(results).toHaveCount(3);
      await expect(results.nth(2)).toContainText('Get order');
      await expect(results.nth(2)).toContainText('200');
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

  test('with the response below, opening the values leaves it in view', async ({ pageWithUserData: page }) => {
    const responsePane = page.getByTestId('response-pane');
    const height = async () => {
      const [pane, window] = await Promise.all([responsePane.boundingBox(), page.evaluate(() => innerHeight)]);
      return Math.min(pane!.y + pane!.height, window) - pane!.y;
    };
    await openCollection(page, COLLECTION);
    await openRequest(page, COLLECTION, 'Get order', { persist: true });
    await buildTitleBarLocators(page).responseLayoutToggle().click();
    await expect(page.locator('.vertical-layout').first()).toBeVisible();
    // The request takes all the height it can without folding the response.
    const [bar, pane] = await Promise.all([page.locator('div.dragbar-wrapper').boundingBox(), responsePane.boundingBox()]);
    await page.mouse.move(bar!.x + bar!.width / 2, bar!.y + bar!.height / 2);
    await page.mouse.down();
    await page.mouse.move(bar!.x + bar!.width / 2, pane!.y + pane!.height - 130, { steps: 5 });
    await page.mouse.up();

    await page.getByTestId('thread-values').click();
    await expect(page.getByTestId('thread-values-table')).toBeVisible();
    await expect.poll(height).toBeGreaterThan(110);
    await buildTitleBarLocators(page).responseLayoutToggle().click();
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
