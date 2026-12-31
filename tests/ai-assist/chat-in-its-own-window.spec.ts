import * as path from 'path';
import { test, expect, closeElectronApp, waitForReadyPage } from '../../playwright';
import { closeAllCollections, createCollection, createRequest } from '../utils/page';
import { buildCommonLocators } from '../utils/page/locators';

// The main window draws the chat inside the new one, so both have to share a process: Electron 45 puts the new
// window in a process of its own unless it asks for the same sandbox as the window that opens it.
test('the chat moves to its own window and back to the sidebar', async ({ launchElectronApp, createTmpDir }) => {
  const app = await launchElectronApp({ initUserDataPath: path.join(__dirname, 'init-user-data-local-model') });
  const page = await waitForReadyPage(app);
  const locators = buildCommonLocators(page);
  const collectionName = 'chat-window';

  await createCollection(page, collectionName, await createTmpDir(collectionName));
  await createRequest(page, 'items', collectionName, { url: 'https://api.example.com/items' });
  await locators.sidebar.request('items').click();
  await locators.aiPreview.chat.sidebarToggle().click();
  await expect(locators.aiPreview.chat.composer()).toBeVisible();

  await page.getByTestId('ai-popout-toggle').click();
  // In development React mounts the window twice, so a first one opens and closes at once: wait for the one that stays
  let chatWindow = page;
  await expect(async () => {
    const others = app.windows().filter((win) => win !== page);
    expect(others).toHaveLength(1);
    chatWindow = others[0];
    await expect(chatWindow.getByTestId('ai-popout-toggle')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  const chat = buildCommonLocators(chatWindow).aiPreview.chat;

  await expect(chat.composer()).toBeVisible();
  await expect(locators.aiPreview.chat.composer()).toHaveCount(0);
  await chat.composer().fill('typed in the new window');
  await expect(chat.composer()).toHaveValue('typed in the new window');
  // The window shows answers of a model: it must not reach Node or the app's own bridge
  expect(await chatWindow.evaluate(() => [typeof (window as any).require, typeof (window as any).ipcRenderer])).toEqual([
    'undefined',
    'undefined'
  ]);

  expect(chatWindow.isClosed()).toBe(false);
  // The button closes the window it is in, so the click ends with that window gone
  await Promise.all([
    chatWindow.waitForEvent('close'),
    chatWindow.getByTestId('ai-popout-toggle').dispatchEvent('click').catch(() => {})
  ]);
  await expect(locators.aiPreview.chat.composer()).toBeVisible();
  await expect.poll(() => app.windows().length).toBe(1);

  await closeAllCollections(page);
  await closeElectronApp(app);
});
