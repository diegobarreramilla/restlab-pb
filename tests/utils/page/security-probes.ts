import { Page, expect } from '../../../playwright';

type ProbeMode = 'no-auth' | 'other-environment';

/** «Test authorization»: the entry in the response actions menu and the dialog that sends the probes. */
export const buildSecurityProbeLocators = (page: Page) => ({
  menuItem: () => page.getByTestId('response-actions-menu-test-authorization'),
  send: (mode: ProbeMode) => page.getByTestId(`security-probe-send-${mode}`),
  result: (mode: ProbeMode) => page.getByTestId(`security-probe-result-${mode}`),
  save: (mode: ProbeMode) => page.getByTestId(`security-probe-save-${mode}`),
  environment: () => page.getByTestId('security-probe-environment')
});

/** Opens «Test authorization» from the response actions menu. */
export const openSecurityProbe = async (page: Page) => {
  const menu = page.getByTestId('response-actions-menu');
  await expect(menu).toBeVisible();
  await menu.click();
  await buildSecurityProbeLocators(page).menuItem().click();
  await expect(buildSecurityProbeLocators(page).send('no-auth')).toBeVisible();
};
