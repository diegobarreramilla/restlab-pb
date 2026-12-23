import { test, expect } from '../../../playwright';
import {
  closeAllCollections,
  createCollection,
  createRequest,
  openRequest,
  selectRequestBodyMode
} from '../../utils/page';
import { buildRequestLocators } from '../../utils/request';
import { codeMirrorOf, readEditorValue } from '../../utils/page/autocomplete';
import { buildPreferencesLocators, openPreferences, selectPreferencesTab } from '../../utils/page/preferences';

const setVimMode = async (page, on: boolean) => {
  await openPreferences(page);
  await selectPreferencesTab(page, 'Keybindings');
  const toggle = buildPreferencesLocators(page).vimModeToggle();
  const checkbox = toggle.locator('input[type="checkbox"]');
  if ((await checkbox.isChecked()) !== on) {
    await toggle.locator('label').click();
    await expect(checkbox).toBeChecked({ checked: on });
  }
};

test.describe('Vim mode in code editors', () => {
  test.afterEach(async ({ page }) => {
    await setVimMode(page, false);
    await closeAllCollections(page);
  });

  test('the body editor starts in normal mode and types after i', async ({ page, createTmpDir }) => {
    const collectionName = 'vim-mode';
    const requestName = 'vim-request';

    await setVimMode(page, true);
    await createCollection(page, collectionName, await createTmpDir());
    await createRequest(page, requestName, collectionName, { url: 'https://example.com/api' });
    await openRequest(page, collectionName, requestName);
    await selectRequestBodyMode(page, 'JSON');

    const editor = codeMirrorOf(buildRequestLocators(page).bodyEditor());
    await editor.click();
    await page.keyboard.type('x');
    expect(await readEditorValue(editor)).toBe('');

    await page.keyboard.type('i');
    await page.keyboard.type('42');
    await page.keyboard.press('Escape');
    await expect.poll(() => readEditorValue(editor)).toBe('42');
  });
});
