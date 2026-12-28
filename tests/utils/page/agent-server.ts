import { test, Page } from '../../../playwright';
import { closePreferences, openPreferences, selectPreferencesTab } from './preferences';

/** Preferences › Agent: the local MCP server the user's own coding agent calls. */
export const buildAgentServerLocators = (page: Page) => ({
  pane: () => page.getByTestId('agent-server'),
  enabled: () => page.getByTestId('agent-server-enabled'),
  enabledCheckbox: () => page.getByTestId('agent-server-enabled').locator('input[type="checkbox"]'),
  port: () => page.getByTestId('agent-server-port'),
  connection: () => page.getByTestId('agent-server-connection'),
  claudeCode: () => page.getByTestId('agent-server-claude-code'),
  copyClaudeCode: () => page.getByTestId('agent-server-claude-code-copy'),
  codex: () => page.getByTestId('agent-server-codex'),
  tools: () => page.getByTestId('agent-server-tools').getByRole('listitem'),
  regenerate: () => page.getByTestId('agent-server-regenerate')
});

/** «MCP» in the title bar and its panel. */
export const buildAgentConnectLocators = (page: Page) => ({
  trigger: () => page.getByTestId('agent-connect'),
  detail: () => page.getByTestId('agent-connect-detail'),
  panel: () => page.getByTestId('agent-connect-panel'),
  state: () => page.getByTestId('agent-connect-state'),
  client: (name: string) => page.getByTestId('agent-connect-panel').getByRole('radio', { name }),
  command: () => page.getByTestId('agent-connect-command'),
  copyCommand: () => page.getByTestId('agent-connect-command-copy'),
  preferences: () => page.getByTestId('agent-connect-preferences')
});

/** Opens Preferences › Agent. */
export const openAgentServerPreferences = async (page: Page) => {
  await openPreferences(page);
  await selectPreferencesTab(page, 'Agent');
  await buildAgentServerLocators(page).pane().waitFor();
};

/** Turns the server off if it is on, from Preferences, and closes them: the app outlives the test. */
export const turnOffAgentServer = async (page: Page) => {
  await test.step('Turn the agent server off', async () => {
    const agentServer = buildAgentServerLocators(page);
    await openAgentServerPreferences(page);
    if (await agentServer.enabledCheckbox().isChecked()) {
      await agentServer.enabled().click();
      await agentServer.connection().waitFor({ state: 'detached' });
    }
    await closePreferences(page);
  });
};
