import { Page } from '../../../playwright';

/** The collection Overview's link between a collection and the project whose code declares its routes. */
export const buildProjectRoutesLocators = (page: Page) => ({
  link: () => page.getByTestId('project-routes-link'),
  summary: () => page.getByTestId('project-routes-summary'),
  /** Where the requests of the collection and the routes of the project disagree. */
  driftToggle: () => page.getByTestId('code-drift-toggle'),
  driftRow: (kind: string) => page.locator(`[data-testid="code-drift-row"][data-kind="${kind}"]`),
  driftOpen: (requestName: string) => page.getByTestId('code-drift-open').filter({ hasText: requestName })
});
