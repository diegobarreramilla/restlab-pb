import { Page, expect, test } from '../../../playwright';

/** «This is right», opened from the response actions menu. */
export const buildResponseCheckLocators = (page: Page) => ({
  menuItem: () => page.getByTestId('response-actions-menu-this-is-right'),
  status: () => page.getByTestId('response-check-status'),
  loose: () => page.getByTestId('response-check-loose'),
  code: () => page.getByTestId('response-check-code'),
  submit: () => page.getByTestId('response-check-submit-btn')
});

export const openResponseCheck = async (page: Page) => {
  await test.step('Open «This is right»', async () => {
    const check = buildResponseCheckLocators(page);
    await page.getByTestId('response-actions-menu').click();
    await check.menuItem().click();
    await expect(check.status()).toBeVisible();
  });
};
