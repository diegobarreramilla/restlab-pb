import { Page } from '../../../playwright';

/** The "Unsaved changes" prompt shown when tabs with unsaved work are closed together. */
export const buildUnsavedChangesModalLocators = (page: Page) => {
  const root = () => page.locator('.routejay-modal').filter({ has: page.locator('.routejay-modal-header-title').filter({ hasText: 'Unsaved changes' }) });

  return {
    root,
    button: (name: 'Save' | 'Save All' | 'Don\'t Save' | 'Cancel') => root().getByRole('button', { name, exact: true }),
    item: (label: string) => root().getByRole('listitem').filter({ hasText: label }),
    inspectTabButton: (label: string) => root().getByRole('listitem').filter({ hasText: label }).getByRole('button', { name: 'Inspect tab' })
  };
};
