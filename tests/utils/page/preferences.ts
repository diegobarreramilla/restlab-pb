import { test, expect, Page, ElectronApplication } from '../../../playwright';

/**
 * Locators for the Preferences dialog: the status-bar trigger that opens it
 * and the top-level tabs inside it (General, Themes, AI, ...).
 */
export const buildPreferencesLocators = (page: Page) => ({
  /** Status-bar button that opens the Preferences dialog */
  // By its trigger, not its label: it is found in whatever language the interface is in
  statusBarTrigger: () => page.locator('[data-trigger="preferences"]'),
  /** The Vim mode switch on the Keybindings tab */
  vimModeToggle: () => page.getByTestId('vim-mode-toggle'),
  /** A top-level tab inside the Preferences dialog (exact name match) */
  tab: (name: string) => page.getByRole('tab', { name, exact: true }),
  tabByKey: (key: string) => page.locator(`#${key}-tab`),
  /** The Preferences request tab (used to close the dialog) */
  requestTab: () => page.locator('.request-tab').filter({ hasText: 'Preferences' }),

  /** Locators on the General panel */
  general: {
    autoSaveEnabled: () => page.locator('#autoSaveEnabled'),
    autoSaveInterval: () => page.locator('#autoSaveInterval'),
    /** The "Request Timeout (in ms)" field on the General tab */
    requestTimeoutInput: () => page.locator('input[name="timeout"]')
  },
  /** Locators on the Display panel */
  display: {
    /** The "Show the tab bar" checkbox */
    showTabBar: () => page.getByTestId('display-show-tab-bar'),
    /** The interface language selector ('system', 'en', 'es') */
    language: () => page.getByTestId('display-language')
  },
  /** Locators on the Themes panel */
  themes: {
    mode: (label: 'Light' | 'Dark' | 'System') => page.getByRole('button', { name: label, exact: true }),
    variant: (id: string) => page.getByTestId(`theme-variant-${id}`),
    remove: (id: string) => page.getByTestId(`theme-remove-${id}`),
    importFile: () => page.getByTestId('theme-import-file'),
    importOmarchy: () => page.getByTestId('theme-import-omarchy'),
    catalogOpen: () => page.getByTestId('theme-catalog-open'),
    catalogEntry: (id: string) => page.getByTestId(`theme-catalog-${id}`),
    catalogInstall: (id: string) => page.getByTestId(`theme-catalog-install-${id}`)
  },
  /** Locators of the appearance settings on the Themes panel */
  appearance: {
    font: (font: 'geist' | 'inter' | 'plex' | 'system') => page.getByTestId(`appearance-font-${font}`),
    density: (density: 'comfortable' | 'compact') => page.getByTestId(`appearance-density-${density}`),
    radius: () => page.getByTestId('appearance-radius'),
    mosaico: () => page.getByTestId('appearance-mosaico'),
    transparentWindow: () => page.getByTestId('appearance-transparent-window'),
    windowOpacity: () => page.getByTestId('appearance-window-opacity')
  },
  /** Locators on the Support panel */
  support: {
    /** The whole Support panel, to look at every link it holds */
    panel: () => page.getByTestId('preferences-support'),
    /** One of the Support links by key ('documentation', 'report-issues', 'github') */
    link: (key: string) => page.getByTestId(`support-${key}`),
    /** The note shown when there is nothing to link to */
    emptyNote: () => page.getByTestId('support-empty')
  },
  /** The heading of the "Where your data lives" block in Privacy */
  privacyDataLivesTitle: () => page.getByTestId('privacy-data-lives').locator('.privacy-block-title'),
  /** The title of a settings group (e.g. "Privacy"), matched exactly */
  groupTitle: (text: string) => page.locator('.settings-group-title').getByText(text, { exact: true }),
  /** Locators on the Keybindings tab, each takes the action id (e.g. `triggerAutocomplete`) */
  keybindings: {
    row: (action: string) => page.getByTestId(`keybinding-row-${action}`),
    input: (action: string) => page.getByTestId(`keybinding-input-${action}`),
    resetButton: (action: string) => page.getByTestId(`keybinding-reset-${action}`)
  },
  /** The open Preferences tab in the tab bar */
  openTab: () => page.locator('.request-tab').filter({ hasText: 'Preferences' }),
  /** Close control on the open Preferences tab */
  openTabCloseIcon: () => page.locator('.request-tab').filter({ hasText: 'Preferences' }).locator('.close-icon'),

  /** Locators for the System Proxy panel */
  systemProxy: buildSystemProxyModeLocators(page)

});

const buildSystemProxyModeLocators = (page: Page) => ({
  /** Returns the locator for the System Proxy mode radio button */
  systemProxyMode: () => page.getByRole('radio', { name: 'System Proxy' }),
  /** The "Refresh" button in the System Proxy panel */
  systemProxyRefreshButton: () => page.getByTestId('system-proxy-refresh-button'),
  /** The "Last refreshed at <timestamp>" label in the System Proxy panel */
  systemProxyLastRefreshedLabel: () => page.getByTestId('system-proxy-last-refreshed')
});

/**
 * Open the Preferences dialog via the status bar. Waits for the app to finish
 * loading first so the status bar is interactive.
 */
export const openPreferences = async (page: Page) => {
  await test.step('Open Preferences', async () => {
    const preferences = buildPreferencesLocators(page);
    await page.locator('[data-app-state="loaded"]').waitFor();
    await preferences.statusBarTrigger().click();
  });
};

/**
 * Switch to a top-level tab inside the (already open) Preferences dialog.
 */
export const selectPreferencesTab = async (page: Page, name: string) => {
  await test.step(`Select Preferences tab "${name}"`, async () => {
    const preferences = buildPreferencesLocators(page);
    await preferences.tab(name).click();
  });
};

/**
 * Import a theme on the (open) Themes panel, answering the main process's file or folder dialog with `pickedPath`.
 */
export const importThemeFromDialog = async (
  page: Page,
  electronApp: ElectronApplication,
  source: 'file' | 'omarchy',
  pickedPath: string
) => {
  await test.step(`Import a theme from ${pickedPath}`, async () => {
    await electronApp.evaluate(({ dialog }, picked) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [picked] });
    }, pickedPath);
    const { themes } = buildPreferencesLocators(page);
    await (source === 'file' ? themes.importFile() : themes.importOmarchy()).click();
  });
};

/**
 * Answer the main process's requests for the theme catalog with the files in `catalogDirectory`, so a spec never
 * reaches the network. Counts the requests, for specs that check none is made.
 */
export const serveThemeCatalogFrom = async (electronApp: ElectronApplication, catalogDirectory: string) => {
  await electronApp.evaluate((_, directory) => {
    const fs = process.mainModule.require('fs');
    const path = process.mainModule.require('path');
    (globalThis as any).__themeCatalogRequests = 0;
    globalThis.fetch = (async (url: string) => {
      (globalThis as any).__themeCatalogRequests += 1;
      const filePath = path.join(directory, String(url).split('/themes-catalog/')[1] || '');
      const found = fs.existsSync(filePath);
      return new Response(found ? fs.readFileSync(filePath) : '', { status: found ? 200 : 404 });
    }) as any;
  }, catalogDirectory);
};

/**
 * Close the (open) Preferences dialog by closing its request tab.
 */
export const closePreferences = async (page: Page) => {
  await test.step('Close Preferences', async () => {
    const preferences = buildPreferencesLocators(page);
    const tab = preferences.requestTab();
    await tab.hover();
    await tab.locator('.close-icon').click({ force: true });
  });
};

/**
 * Toggle Auto Save in Preferences (and optionally set the save-delay interval).
 * Opens Preferences, applies the change on the General tab, waits for the
 * preferences form to persist (500ms debounce), then closes the dialog.
 * @param options.enabled - Whether Auto Save should be on
 * @param options.intervalMs - Save delay in ms (min 500); only applied when enabling
 */
export const setAutoSave = async (
  page: Page,
  { enabled, intervalMs }: { enabled: boolean; intervalMs?: number }
) => {
  await test.step(`Set Auto Save ${enabled ? `on${intervalMs !== undefined ? ` (${intervalMs}ms)` : ''}` : 'off'}`, async () => {
    const preferences = buildPreferencesLocators(page);
    await openPreferences(page);
    await selectPreferencesTab(page, 'General');

    if (enabled) {
      await preferences.general.autoSaveEnabled().check();
      if (intervalMs !== undefined) {
        await preferences.general.autoSaveInterval().fill(String(intervalMs));
      }
    } else {
      await preferences.general.autoSaveEnabled().uncheck();
    }

    // The preferences form persists on a 500ms debounce.
    await page.waitForTimeout(800);
    await closePreferences(page);
  });
};

/* Set the global "Request Timeout (in ms)" preference (General tab) that a
 * request with timeout="inherit" falls back to. Closing the Preferences tab
 * unmounts the form, which flushes its debounced save.
 */
export const setRequestTimeoutPreference = async (page: Page, value: string) => {
  await test.step(`Set global request timeout preference to ${value}ms`, async () => {
    const preferences = buildPreferencesLocators(page);
    await openPreferences(page);
    await selectPreferencesTab(page, 'General');
    await preferences.general.requestTimeoutInput().fill(value);
    // Wait for the value to commit before closing so the debounced save flushes the new value on unmount
    await expect(preferences.general.requestTimeoutInput()).toHaveValue(value, { timeout: 5000 });
    await preferences.openTab().hover();
    await preferences.openTabCloseIcon().click({ force: true });
    await preferences.openTab().waitFor({ state: 'detached' });
  });
};
