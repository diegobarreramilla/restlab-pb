import { Page } from '../../../playwright';

/** The collection Overview's link between a collection and the project whose code declares its routes. */
export const buildProjectRoutesLocators = (page: Page) => ({
  link: () => page.getByTestId('project-routes-link'),
  summary: () => page.getByTestId('project-routes-summary')
});
