import path from 'path';
import { closeElectronApp, expect, test } from '../../playwright';
import {
  buildCommonLocators,
  closeAllCollections,
  createCollection,
  createRequest,
  runPaletteCommand,
  waitForReadyPage,
  waitForSnapshotSplit
} from '../utils/page';
import { collectionName, openRequest, pressShortcut, setupBoundActionsData } from './helpers';

test.describe('Split work area', () => {
  test.beforeEach(async ({ pageWithUserData: page, createTmpDir }) => {
    await page.locator('[data-app-state="loaded"]').waitFor();
    await setupBoundActionsData(page, createTmpDir);
  });

  test.afterEach(async ({ pageWithUserData: page }) => {
    await closeAllCollections(page);
  });

  test('two panes show their own request and the shortcuts follow the focus', async ({ pageWithUserData: page }) => {
    const { workArea, tabs } = buildCommonLocators(page);
    await createRequest(page, 'split-left', collectionName, { url: 'https://left.example.com', method: 'GET' });
    await createRequest(page, 'split-right', collectionName, { url: 'https://right.example.com', method: 'GET' });
    await openRequest(page, collectionName, 'split-left', { persist: true });

    await test.step('Alt+\\ splits the work area; both panes start on the open request', async () => {
      await pressShortcut(page, 'Alt', 'Backslash');
      await expect(workArea.panes()).toHaveCount(2);
      await expect(workArea.pane('first')).toContainText('left.example.com');
      await expect(workArea.pane('second')).toHaveClass(/focused/);
    });

    await test.step('Opening another request changes only the focused pane', async () => {
      await openRequest(page, collectionName, 'split-right', { persist: true });
      await expect(workArea.pane('second')).toContainText('right.example.com');
      await expect(workArea.pane('first')).toContainText('left.example.com');
    });

    await test.step('Alt+H moves the focus left, and the tab bar follows it', async () => {
      await pressShortcut(page, 'Alt', 'KeyH');
      await expect(workArea.pane('first')).toHaveClass(/focused/);
      await expect(tabs.activeRequestTab()).toContainText('split-left');
    });

    await test.step('Pressing inside a pane gives it the focus', async () => {
      await workArea.pane('second').click({ position: { x: 40, y: 40 } });
      await expect(workArea.pane('second')).toHaveClass(/focused/);
      await expect(tabs.activeRequestTab()).toContainText('split-right');
    });

    await test.step('The palette closes the split and keeps the focused request', async () => {
      await runPaletteCommand(page, 'close the split', 'view.closeSplit');
      await expect(workArea.panes()).toHaveCount(0);
      await expect(workArea.area()).toContainText('right.example.com');
    });
  });
});

test.describe('Split work area after a restart', () => {
  test.setTimeout(120000);

  test('comes back with the same request in the other pane', async ({ launchElectronApp, createTmpDir }) => {
    const userDataPath = await createTmpDir('split-restart');
    const collectionDir = await createTmpDir('split-restart-collection');
    const app = await launchElectronApp({ userDataPath });
    const page = await waitForReadyPage(app);

    await createCollection(page, 'split-restart', collectionDir);
    await createRequest(page, 'kept-left', 'split-restart', { url: 'https://kept-left.example.com', method: 'GET' });
    await createRequest(page, 'kept-right', 'split-restart', { url: 'https://kept-right.example.com', method: 'GET' });
    await openRequest(page, 'split-restart', 'kept-left', { persist: true });
    await pressShortcut(page, 'Alt', 'Backslash');
    await openRequest(page, 'split-restart', 'kept-right', { persist: true });
    await expect(buildCommonLocators(page).workArea.pane('first')).toContainText('kept-left.example.com');

    await waitForSnapshotSplit(userDataPath, path.join(collectionDir, 'split-restart', 'kept-left.yml'));
    await closeElectronApp(app);

    const restarted = await launchElectronApp({ userDataPath });
    const restartedPage = await waitForReadyPage(restarted);
    const { workArea } = buildCommonLocators(restartedPage);

    await expect(workArea.panes()).toHaveCount(2, { timeout: 15000 });
    await expect(workArea.pane('first')).toContainText('kept-left.example.com');
    await expect(workArea.pane('second')).toContainText('kept-right.example.com');
    await expect(workArea.pane('second')).toHaveClass(/focused/);
    await closeElectronApp(restarted);
  });
});
