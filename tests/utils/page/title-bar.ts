import { Page, test } from '../../../playwright';

export const buildTitleBarLocators = (page: Page) => ({
  workspaceMenuTrigger: () => page.getByTestId('workspace-menu'),
  activeWorkspaceName: () => page.getByTestId('workspace-menu').getByTestId('workspace-name'),
  createWorkspaceOption: () => page.getByTestId('workspace-menu-create-workspace'),
  openWorkspaceOption: () => page.getByTestId('workspace-menu-open-workspace'),
  importWorkspaceOption: () => page.getByTestId('workspace-menu-import-workspace'),
  manageWorkspacesOption: () => page.getByTestId('workspace-menu-manage-workspaces'),
  /** The «restlab» wordmark, which is also the Home button */
  wordmark: () => page.getByTestId('app-titlebar').getByRole('button', { name: 'Home' }),
  /** The drawn «restlab» inside the Home button */
  wordmarkDrawing: () => page.getByTestId('app-titlebar').getByRole('button', { name: 'Home' }).getByTestId('brand-wordmark'),
  goTo: () => page.getByTestId('titlebar-go-to'),
  appearance: () => page.getByTestId('titlebar-appearance'),
  themeMenu: () => page.getByRole('dialog', { name: 'Theme selector' }),
  moreAppearanceSettings: () => page.getByTestId('appearance-more-settings'),
  responseLayoutToggle: () => page.getByTestId('app-titlebar').getByTestId('response-layout-toggle-btn'),
  /** The "Offline" / "Back online" label, present only while offline and for a moment after reconnecting */
  offlineBadge: () => page.getByTestId('app-titlebar').getByTestId('offline-badge'),
  /** The numbered module bar, shown in place of the app name while a collection tab is active */
  moduleNav: () => page.getByTestId('app-titlebar').getByTestId('module-nav'),
  moduleNavItem: (module: 'requests' | 'environments' | 'specification' | 'simulator' | 'runner' | 'git') => page.getByTestId(`module-nav-${module}`)
});

export const clickImportWorkspace = async (page: Page) => {
  const titleBar = buildTitleBarLocators(page);
  await test.step('Open workspace menu and click "Import workspace"', async () => {
    await titleBar.workspaceMenuTrigger().click();
    await titleBar.importWorkspaceOption().click();
  });
};

export const clickOpenWorkspace = async (page: Page) => {
  const titleBar = buildTitleBarLocators(page);
  await test.step('Open the workspace menu and click "Open workspace"', async () => {
    await titleBar.workspaceMenuTrigger().click();
    await titleBar.openWorkspaceOption().click();
  });
};

/**
 * Open the Manage Workspace section from the title bar's workspace menu.
 * @param page - The page object
 */
export const openManageWorkspaces = async (page: Page) => {
  await test.step('Open the Manage Workspace section', async () => {
    const titleBar = buildTitleBarLocators(page);
    await titleBar.workspaceMenuTrigger().click();
    await titleBar.manageWorkspacesOption().click();
  });
};
