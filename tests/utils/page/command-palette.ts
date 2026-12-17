import { Page, test, expect } from '../../../playwright';

export const buildCommandPaletteLocators = (page: Page) => ({
  input: () => page.getByTestId('global-search-input'),
  command: (id: string) => page.getByTestId(`palette-command-${id}`),
  commands: () => page.locator('[data-testid^="palette-command-"]')
});

/**
 * Open the search with Ctrl/Cmd+K, type `>` and a query, and run the command with the given id.
 */
export const runPaletteCommand = async (page: Page, query: string, id: string) => {
  await test.step(`Run "${id}" from the command palette`, async () => {
    const palette = buildCommandPaletteLocators(page);
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+KeyK' : 'Control+KeyK');
    await expect(palette.input()).toBeVisible();
    await palette.input().fill(`> ${query}`);
    await palette.command(id).click();
    await expect(palette.input()).toBeHidden();
  });
};
