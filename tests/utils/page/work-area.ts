import { Page } from '../../../playwright';

export const buildWorkAreaLocators = (page: Page) => ({
  area: () => page.getByTestId('work-area'),
  pane: (position: 'first' | 'second') => page.getByTestId(`work-area-pane-${position}`),
  panes: () => page.locator('[data-testid^="work-area-pane-"]')
});
