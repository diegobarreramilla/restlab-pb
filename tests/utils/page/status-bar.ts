import { Page } from '../../../playwright';

/** The segmented status bar at the bottom of the window. A segment with nothing to say is not rendered. */
export const buildStatusBarLocators = (page: Page) => ({
  branch: () => page.getByTestId('status-branch'),
  environment: () => page.getByTestId('status-environment'),
  strictNetwork: () => page.getByTestId('status-strict-network'),
  theme: () => page.getByTestId('status-theme'),
  version: () => page.getByTestId('status-version')
});
