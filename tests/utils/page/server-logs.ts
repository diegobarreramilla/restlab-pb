import { Page } from '../../../playwright';

/**
 * The log source in the collection overview and the Server tab of the response pane.
 */
export const buildServerLogsLocators = (page: Page) => ({
  setup: () => page.getByTestId('server-logs-setup'),
  chooseFile: () => page.getByTestId('server-logs-choose-file'),
  summary: () => page.getByTestId('server-logs-summary'),
  toggle: () => page.getByTestId('server-logs-toggle'),
  requestIdOption: () => page.getByTestId('server-logs-request-id'),
  remove: () => page.getByTestId('server-logs-remove'),
  tab: () => page.getByTestId('responsive-tab-server'),
  panel: () => page.getByTestId('server-logs'),
  filter: () => page.getByTestId('server-logs-filter'),
  lines: () => page.getByTestId('server-logs-line'),
  location: () => page.getByTestId('server-logs-location'),
  onlyThisRequest: () => page.getByTestId('server-logs-only-request')
});
