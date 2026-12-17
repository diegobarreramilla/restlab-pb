import { expect, test } from '../../playwright';
import { buildCommonLocators, closeAllCollections, createRequest, runPaletteCommand } from '../utils/page';
import { buildMockServerLocators } from '../utils/page/mock-server';
import { collectionName, modifier, openRequest, pressShortcut, setupBoundActionsData } from './helpers';

test.describe('Modules and command palette', () => {
  test.beforeEach(async ({ pageWithUserData: page, createTmpDir }) => {
    await page.locator('[data-app-state="loaded"]').waitFor();
    await setupBoundActionsData(page, createTmpDir);
  });

  test.afterEach(async ({ pageWithUserData: page }) => {
    await closeAllCollections(page);
  });

  test('the modules switch with Alt+number, a click or the palette', async ({ pageWithUserData: page }) => {
    const locators = buildCommonLocators(page);
    const { titleBar } = locators;
    const requestName = 'kb-module-request';
    await createRequest(page, requestName, collectionName, { url: 'https://example.com', method: 'GET' });
    await openRequest(page, collectionName, requestName, { persist: true });

    await test.step('The module bar marks Requests while a request is open', async () => {
      await expect(titleBar.moduleNav()).toBeVisible();
      await expect(titleBar.moduleNavItem('requests')).toHaveAttribute('aria-current', 'page');
    });

    await test.step('Alt+2 opens the environments of the collection', async () => {
      await pressShortcut(page, 'Alt', 'Digit2');
      await expect(titleBar.moduleNavItem('environments')).toHaveAttribute('aria-current', 'page');
    });

    await test.step('A click on Git opens the Git page of the collection settings', async () => {
      await titleBar.moduleNavItem('git').click();
      await expect(titleBar.moduleNavItem('git')).toHaveAttribute('aria-current', 'page');
      await expect(page.getByTestId('collection-settings-tab-git')).toHaveClass(/active/);
    });

    await test.step('Alt+4 offers to create a mock server when the collection has none', async () => {
      const mockServer = buildMockServerLocators(page);
      await pressShortcut(page, 'Alt', 'Digit4');
      await expect(mockServer.createModal()).toBeVisible();
      await pressShortcut(page, 'Escape');
      await expect(mockServer.createModal()).toBeHidden();
    });

    await test.step('Alt+1 returns to the last request', async () => {
      await pressShortcut(page, 'Alt', 'Digit1');
      await expect(locators.tabs.activeRequestTab()).toContainText(requestName);
    });

    await test.step('The palette runs a module command', async () => {
      await runPaletteCommand(page, 'run coll', 'modules.runner');
      await expect(titleBar.moduleNavItem('runner')).toHaveAttribute('aria-current', 'page');
    });
  });

  test('typing > in the search lists commands with their module and shortcut', async ({ pageWithUserData: page }) => {
    const { commandPalette } = buildCommonLocators(page);
    await pressShortcut(page, modifier, 'KeyK');
    await commandPalette.input().fill('>');
    await expect(commandPalette.command('tabs.saveAll')).toBeVisible();
    await expect(commandPalette.command('modules.git')).toContainText('Git');

    await commandPalette.input().fill('> save all');
    await expect(commandPalette.commands()).toHaveCount(1);

    await commandPalette.input().fill('> nothing like this');
    await expect(commandPalette.commands()).toHaveCount(0);
    await expect(page.getByText('No command matches “nothing like this”.')).toBeVisible();

    await pressShortcut(page, 'Escape');
  });
});
