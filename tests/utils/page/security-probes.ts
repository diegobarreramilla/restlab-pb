import { Page, expect, test } from '../../../playwright';

type ProbeMode = 'no-auth' | 'other-environment';

/** «Test authorization»: the entry in the response actions menu and the dialog that sends the probes. */
export const buildSecurityProbeLocators = (page: Page) => ({
  menuItem: () => page.getByTestId('response-actions-menu-test-authorization'),
  send: (mode: ProbeMode) => page.getByTestId(`security-probe-send-${mode}`),
  result: (mode: ProbeMode) => page.getByTestId(`security-probe-result-${mode}`),
  save: (mode: ProbeMode) => page.getByTestId(`security-probe-save-${mode}`),
  environment: () => page.getByTestId('security-probe-environment'),
  leaks: () => page.getByTestId('security-findings')
});

/** Opens «Test authorization» from the response actions menu. */
export const openSecurityProbe = async (page: Page) => {
  await test.step('Open «Test authorization»', async () => {
    const probe = buildSecurityProbeLocators(page);
    const menu = page.getByTestId('response-actions-menu');
    await expect(menu).toBeVisible();
    await menu.click();
    await probe.menuItem().click();
    await expect(probe.send('no-auth')).toBeVisible();
  });
};

/** Sends one probe from the open dialog and waits for what the dialog makes of the answer. */
export const sendSecurityProbe = async (page: Page, mode: ProbeMode, verdict: 'finding' | 'refused' | 'other' | 'error') => {
  await test.step(`Send the ${mode} probe and expect ${verdict}`, async () => {
    const probe = buildSecurityProbeLocators(page);
    await probe.send(mode).click();
    await expect(probe.result(mode)).toHaveAttribute('data-verdict', verdict);
  });
};

/** Closes the dialog, so the next step (or the next test, in the same app) starts without it. */
export const closeSecurityProbe = async (page: Page) => {
  await test.step('Close «Test authorization»', async () => {
    await page.keyboard.press('Escape');
    await expect(buildSecurityProbeLocators(page).send('no-auth')).toHaveCount(0);
  });
};
