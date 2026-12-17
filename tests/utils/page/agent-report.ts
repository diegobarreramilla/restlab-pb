import { Page, expect } from '../../../playwright';

/**
 * «Copy for agent»: the entry in the response actions menu, the link in the failure card, and the dialog
 * that shows the package before it is copied or saved.
 */
export const buildAgentReportLocators = (page: Page) => ({
  menuItem: () => page.getByTestId('response-actions-menu-copy-for-agent'),
  failureCard: () => page.getByTestId('failure-explanation'),
  failureLink: () => page.getByTestId('failure-explanation-agent'),
  text: () => page.getByTestId('agent-report-text'),
  hidden: () => page.getByTestId('agent-report-hidden'),
  copy: () => page.getByTestId('agent-report-submit-btn'),
  save: () => page.getByTestId('agent-report-save')
});

/** Opens the package of the last send from the response actions menu. */
export const openAgentReportFromMenu = async (page: Page) => {
  const report = buildAgentReportLocators(page);
  const menu = page.getByTestId('response-actions-menu');
  await expect(menu).toBeVisible();
  await menu.click();
  await report.menuItem().click();
  await expect(report.text()).toBeVisible();
};
