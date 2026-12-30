import http from 'http';
import net from 'net';
import { test, expect } from '../../playwright';
import { buildCommonLocators, closePreferences, openAgentServerPreferences, turnOffAgentServer } from '../utils/page';

const freePort = () => new Promise<number>((resolve) => {
  const server = net.createServer();
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address() as net.AddressInfo;
    server.close(() => resolve(port));
  });
});

// What an agent's MCP client sends when its session opens.
const initialize = (port: number, token: string, clientName: string) => new Promise<number>((resolve, reject) => {
  const req = http.request({
    host: '127.0.0.1',
    port,
    path: '/mcp',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'Authorization': `Bearer ${token}` }
  }, (res) => {
    res.resume();
    res.on('end', () => resolve(res.statusCode || 0));
  });
  req.on('error', reject);
  req.end(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: clientName, version: '1.0.0' } } }));
});

test.describe('«MCP» in the title bar', () => {
  test('says where the agent server stands, turns it on, shows how to add it, and names the agent that calls', async ({ page, installFakeClipboard }) => {
    test.setTimeout(2 * 60 * 1000);
    const { agentConnect, agentServer } = buildCommonLocators(page);
    const clipboard = await installFakeClipboard(page);
    const mcpPort = await freePort();
    let token = '';

    try {
      await test.step('Quiet while off: just «MCP», and a panel that says there is nothing to download', async () => {
        await expect(agentConnect.trigger()).toHaveAttribute('data-state', 'off');
        await expect(agentConnect.trigger()).toHaveText('MCP');
        await agentConnect.trigger().click();
        await expect(agentConnect.state()).toHaveText('Off: no program can call Routejay.');
        await expect(agentConnect.panel()).toContainText('There is nothing to download');
        await expect(agentConnect.command()).toHaveCount(0);
        await page.screenshot({ path: test.info().outputPath('mcp-off.png') });
        await page.keyboard.press('Escape');
        await expect(agentConnect.panel()).toBeHidden();
      });

      await test.step('On a free port, it waits for an agent and shows the line for each one', async () => {
        await openAgentServerPreferences(page);
        await agentServer.enabled().click();
        await agentServer.port().fill(String(mcpPort));
        await agentServer.port().press('Enter');
        await expect(agentServer.connection()).toContainText(`127.0.0.1:${mcpPort}`);
        await closePreferences(page);

        await expect(agentConnect.trigger()).toHaveAttribute('data-state', 'waiting');
        await expect(agentConnect.detail()).toHaveText('waiting');
        await agentConnect.trigger().click();
        await expect(agentConnect.state()).toContainText(`Listening on http://127.0.0.1:${mcpPort}/mcp`);
        await expect(agentConnect.command()).toContainText(`claude mcp add --transport http routejay http://127.0.0.1:${mcpPort}/mcp`);
        await agentConnect.copyCommand().click();
        await expect.poll(() => clipboard.copiedText()).toMatch(/Bearer [A-Za-z0-9_-]{43}"$/);
        token = /Bearer ([A-Za-z0-9_-]{43})"$/.exec(await clipboard.copiedText())?.[1] || '';
        await expect(agentConnect.command()).not.toContainText(token);

        await agentConnect.client('Codex').click();
        await expect(agentConnect.command()).toContainText('[mcp_servers.routejay]');
        await agentConnect.client('Others').click();
        await expect(agentConnect.command()).toContainText('"mcpServers"');
        await page.screenshot({ path: test.info().outputPath('mcp-waiting-panel.png') });
        await page.keyboard.press('Escape');
      });

      await test.step('An agent that opens a session shows up by name, and leaves when the token changes', async () => {
        expect(await initialize(mcpPort, token, 'claude-code')).toBe(200);
        await expect(agentConnect.trigger()).toHaveAttribute('data-state', 'connected');
        await expect(agentConnect.detail()).toHaveText('Claude Code');
        await page.screenshot({ path: test.info().outputPath('mcp-connected.png'), clip: { x: 0, y: 0, width: page.viewportSize()?.width || 1280, height: 40 } });

        await agentConnect.trigger().click();
        await expect(agentConnect.state()).toContainText('Connected: Claude Code');
        await agentConnect.preferences().click();
        await agentServer.regenerate().click();
        await closePreferences(page);
        await expect(agentConnect.trigger()).toHaveAttribute('data-state', 'waiting');
        // The old token no longer opens the server.
        expect(await initialize(mcpPort, token, 'claude-code')).toBe(401);
        await expect(agentConnect.detail()).toHaveText('waiting');
      });
    } finally {
      // A failed cleanup must not hide the step that failed.
      await turnOffAgentServer(page).catch(() => {});
    }
    await expect(agentConnect.trigger()).toHaveAttribute('data-state', 'off');
  });
});
