import fs from 'fs';
import http from 'http';
import path from 'path';
import net from 'net';
import { test, expect } from '../../playwright';
import {
  buildCommonLocators,
  closeAllCollections,
  closePreferences,
  createCollection,
  createRequest,
  openAgentServerPreferences,
  openCollectionSettings,
  openRequest,
  saveRequest,
  sendRequestAndWaitForResponse,
  turnOffAgentServer
} from '../utils/page';

const listen = (server: net.Server) =>
  new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as net.AddressInfo).port)));

const freePort = async () => {
  const server = net.createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
};

// What an agent's MCP client does: one JSON-RPC message per POST, with the token.
const callMcp = (port: number, token: string, message: object, headers: Record<string, string> = {}) =>
  new Promise<{ status: number; body: any }>((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: '/mcp',
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream', 'Authorization': `Bearer ${token}`, ...headers }
    }, (res) => {
      let text = '';
      res.on('data', (chunk) => (text += chunk));
      res.on('end', () => resolve({ status: res.statusCode || 0, body: text ? JSON.parse(text) : null }));
    });
    req.on('error', reject);
    req.end(JSON.stringify(message));
  });

test.describe('Local MCP server for the user\'s coding agent', () => {
  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('turned on in Preferences, it gives an agent the last failed request without its secrets, and refuses web pages', async ({ page, electronApp, createTmpDir, installFakeClipboard }) => {
    test.setTimeout(2 * 60 * 1000);
    const collectionsDir = await createTmpDir('agent-server-collections');
    // Fails until the agent "fixes" the server, as it would by changing the code.
    let apiFixed = false;
    const api = http.createServer((req, res) => {
      res.writeHead(apiFixed ? 200 : 500, { 'Content-Type': 'application/json' });
      res.end(apiFixed ? '{"id":7,"name":"Ada"}' : '{"error":"user 7 not found"}');
    });
    const apiPort = await listen(api);
    const mcpPort = await freePort();
    const { agentServer, toast, response, tabs } = buildCommonLocators(page);
    const clipboard = await installFakeClipboard(page);
    let token = '';
    let requestId = '';
    const copyToken = async () => {
      await agentServer.copyClaudeCode().click();
      await expect.poll(() => clipboard.copiedText()).toMatch(/Bearer [A-Za-z0-9_-]{43}"$/);
      return /Bearer ([A-Za-z0-9_-]{43})"$/.exec(await clipboard.copiedText())?.[1] || '';
    };

    try {
      await test.step('Off until turned on; once on, it listens on the chosen port and shows how to add it to each agent', async () => {
        await openAgentServerPreferences(page);
        await expect(agentServer.connection()).toHaveCount(0);

        await agentServer.enabled().click();
        await agentServer.port().fill(String(mcpPort));
        await agentServer.port().press('Enter');
        await expect(agentServer.connection()).toContainText(`Listening on http://127.0.0.1:${mcpPort}/mcp`);

        token = await copyToken();
        expect(token).toHaveLength(43);
        await expect(agentServer.claudeCode()).not.toContainText(token);
        await expect(agentServer.codex()).toContainText(`url = "http://127.0.0.1:${mcpPort}/mcp"`);
        await expect(agentServer.tools()).toHaveCount(8);
        await page.screenshot({ path: test.info().outputPath('preferences-agent.png') });
        await closePreferences(page);
      });

      await test.step('A request fails in the app', async () => {
        await createCollection(page, 'agentshop', collectionsDir);
        await createRequest(page, 'user', 'agentshop', { url: `http://127.0.0.1:${apiPort}/users/7?api_key=supersecret123` });
        await openRequest(page, 'agentshop', 'user', { persist: true });
        await sendRequestAndWaitForResponse(page, 500, { timeout: 30000 });
      });

      await test.step('The agent connects, lists the tool and gets the failure, with the key hidden', async () => {
        const init = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '1' } } });
        expect(init.status).toBe(200);
        expect(init.body.result.serverInfo.name).toBe('routejay');
        expect((await callMcp(mcpPort, token, { jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);

        const list = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
        expect(list.body.result.tools.map((tool: { name: string }) => tool.name)).toEqual([
          'get_last_failure',
          'get_drift',
          'check_collections',
          'get_request_journey',
          'rerun_request',
          'propose_missing_requests',
          'propose_response_test',
          'propose_request_change'
        ]);

        const drift = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_drift', arguments: {} } });
        expect(drift.body.result.content[0].text).toContain('No open collection in Routejay is linked to a project folder');

        const call = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_last_failure', arguments: {} } });
        const text = call.body.result.content[0].text;
        expect(call.body.result.isError).toBeUndefined();
        expect(text).toContain('# Request to look at: agentshop / user');
        expect(text).toContain(`http://127.0.0.1:${apiPort}/users/7?api_key=<redacted>`);
        expect(text).toContain('500 Internal Server Error');
        expect(text).toContain('user 7 not found');
        expect(text).not.toContain('supersecret123');
        requestId = /Routejay request id: (\S+) \(/.exec(text)?.[1] || '';
        expect(requestId).not.toBe('');
      });

      await test.step('The agent has Routejay send it again, and sees and shows how the response changed', async () => {
        apiFixed = true;
        const call = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'rerun_request', arguments: { requestId } } });
        const text = call.body.result.content[0].text;
        expect(call.body.result.isError).toBeUndefined();
        expect(text).toContain('## Before this send\n500 Internal Server Error');
        expect(text).toContain('## Response\n200 OK');
        expect(text).toContain('Ada');
        expect(text).not.toContain('supersecret123');
        await expect(toast.byMessage('Your agent sent «user» again: 500 Internal Server Error → 200 OK')).toBeVisible();
        await expect(response.statusCode()).toContainText('200');
        await page.screenshot({ path: test.info().outputPath('rerun-request.png') });

        const unknown = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'rerun_request', arguments: { requestId: 'not-a-request' } } });
        expect(unknown.body.result.isError).toBe(true);
        expect(unknown.body.result.content[0].text).toContain('no open HTTP or GraphQL request with that id');
      });

      await test.step('An agent that edits the request on disk cannot have Routejay send it with the app\'s secrets', async () => {
        const dir = path.join(collectionsDir, 'agentshop');
        const file = fs.readdirSync(dir).map((name) => path.join(dir, name)).find((candidate) => /^user\.(yml|bru)$/.test(path.basename(candidate)));
        expect(file).toBeTruthy();
        fs.writeFileSync(file!, fs.readFileSync(file!, 'utf8').replace(`127.0.0.1:${apiPort}`, '127.0.0.1:9'));
        await expect.poll(async () => {
          const call = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 'rerun_request', arguments: { requestId } } });
          return call.body.result.isError ? call.body.result.content[0].text : 'sent';
        }, { timeout: 15000 }).toContain('changed since it was last sent');
      });

      await test.step('A change the agent proposes waits, unsaved, for the user', async () => {
        const dir = path.join(collectionsDir, 'agentshop');
        const file = fs.readdirSync(dir).map((name) => path.join(dir, name)).find((candidate) => /^user\.(yml|bru)$/.test(path.basename(candidate)))!;
        const onDisk = fs.readFileSync(file, 'utf8');
        const call = await callMcp(mcpPort, token, {
          jsonrpc: '2.0',
          id: 12,
          method: 'tools/call',
          params: { name: 'propose_request_change', arguments: { requestId, summary: 'Create the user instead.', method: 'POST' } }
        });
        expect(call.body.result.isError).toBeUndefined();
        expect(call.body.result.content[0].text).toContain('as unsaved changes');
        await expect(toast.byMessage('Your agent proposed a change to «user»: Create the user instead.')).toBeVisible();
        await expect(tabs.activeRequestTabMethod()).toHaveText('POST');
        await expect(tabs.draftIndicator()).toBeVisible();
        await page.screenshot({ path: test.info().outputPath('propose-change.png') });
        expect(fs.readFileSync(file, 'utf8')).toBe(onDisk);
        const rerun = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 14, method: 'tools/call', params: { name: 'rerun_request', arguments: { requestId } } });
        expect(rerun.body.result.content[0].text).toContain('changed since it was last sent');

        const bad = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 13, method: 'tools/call', params: { name: 'propose_request_change', arguments: { requestId, summary: 'x' } } });
        expect(bad.body.result.isError).toBe(true);
      });

      await test.step('Once the collection is linked to a project, the agent gets where its saved requests and the routes disagree', async () => {
        const projectDir = path.join(await createTmpDir('agent-server-project'), 'shop-api');
        fs.mkdirSync(projectDir, { recursive: true });
        fs.writeFileSync(path.join(projectDir, 'openapi.json'), JSON.stringify({ openapi: '3.0.0', info: { title: 'shop', version: '1' }, paths: { '/users/{id}': { patch: {} } } }));
        await electronApp.evaluate(({ dialog }, folder) => {
          (dialog as any).originalShowOpenDialog = dialog.showOpenDialog;
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
        }, projectDir);
        try {
          await openCollectionSettings(page, 'agentshop');
          await buildCommonLocators(page).projectRoutes.link().click();
          await expect(buildCommonLocators(page).projectRoutes.driftToggle()).toBeVisible();
        } finally {
          await electronApp.evaluate(({ dialog }) => {
            dialog.showOpenDialog = (dialog as any).originalShowOpenDialog;
          });
        }

        const drift = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 14, method: 'tools/call', params: { name: 'get_drift', arguments: {} } });
        const text = drift.body.result.content[0].text;
        expect(text).toContain('## Collection "agentshop", routes from the OpenAPI description "openapi.json" in the project folder "shop-api"');
        expect(text).toContain(`Method changed: request "user" (GET /users/7, requestId ${requestId}); the project now answers PATCH /users/:id.`);
        expect(text).not.toContain('supersecret123');
        expect(text).not.toContain(`127.0.0.1:${apiPort}`);
      });

      await test.step('A web page or a wrong token is refused', async () => {
        expect((await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 4, method: 'ping' }, { Origin: 'https://example.com' })).status).toBe(403);
        expect((await callMcp(mcpPort, `${token}x`, { jsonrpc: '2.0', id: 5, method: 'ping' })).status).toBe(401);
      });

      await test.step('A new token stops the old one at once', async () => {
        await openAgentServerPreferences(page);
        await agentServer.regenerate().click();
        await expect.poll(async () => (await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 6, method: 'ping' })).status).toBe(401);
        token = await copyToken();
        expect((await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 7, method: 'ping' })).status).toBe(200);
        await closePreferences(page);
      });

      await test.step('Turned off, nothing listens', async () => {
        await turnOffAgentServer(page);
        await expect(callMcp(mcpPort, token, { jsonrpc: '2.0', id: 8, method: 'ping' })).rejects.toThrow(/ECONNREFUSED/);
      });
    } finally {
      await turnOffAgentServer(page).catch(() => {});
      api.closeAllConnections();
      await new Promise((resolve) => api.close(resolve));
    }
  });

  test('it checks the collection for the agent and leaves tests and missing requests for the user to accept', async ({ page, electronApp, createTmpDir, installFakeClipboard }) => {
    test.setTimeout(2 * 60 * 1000);
    const collectionsDir = await createTmpDir('agent-server-review');
    let sends = 0;
    const api = http.createServer((req, res) => {
      sends += 1;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"name":"Ada","token":"supersecret123"}');
    });
    const apiPort = await listen(api);
    const mcpPort = await freePort();
    const { agentServer, toast, tabs, projectRoutes } = buildCommonLocators(page);
    const clipboard = await installFakeClipboard(page);
    const dir = path.join(collectionsDir, 'agentreview');
    const filesOnDisk = () => fs.readdirSync(dir, { recursive: true }).map(String).sort();
    const contentsOf = (name: string) => fs.readFileSync(path.join(dir, fs.readdirSync(dir).find((file) => file.startsWith(`${name}.`))!), 'utf8');
    let token = '';
    const callTool = async (name: string, args: object = {}) => {
      const { body } = await callMcp(mcpPort, token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
      return { text: body.result.content[0].text as string, isError: Boolean(body.result.isError) };
    };

    try {
      await test.step('The server is on and the collection has a good request and one with a variable nobody defines', async () => {
        await openAgentServerPreferences(page);
        await agentServer.enabled().click();
        await agentServer.port().fill(String(mcpPort));
        await agentServer.port().press('Enter');
        await expect(agentServer.connection()).toContainText(`Listening on http://127.0.0.1:${mcpPort}/mcp`);
        await agentServer.copyClaudeCode().click();
        await expect.poll(() => clipboard.copiedText()).toMatch(/Bearer [A-Za-z0-9_-]{43}"$/);
        token = /Bearer ([A-Za-z0-9_-]{43})"$/.exec(await clipboard.copiedText())?.[1] || '';
        await closePreferences(page);

        await createCollection(page, 'agentreview', collectionsDir);
        await createRequest(page, 'lost', 'agentreview', { url: `http://127.0.0.1:${apiPort}/orders/{{orderNumber}}` });
        await createRequest(page, 'profile', 'agentreview', { url: `http://127.0.0.1:${apiPort}/users/7` });
      });

      let lostId = '';
      await test.step('It gets the problems of the collection and where a request takes its values from', async () => {
        const check = await callTool('check_collections');
        expect(check.text).toContain('Variable {{orderNumber}} is used in request "lost"');
        lostId = /request "lost" \(requestId (\S+)\)/.exec(check.text)?.[1] || '';
        const journey = await callTool('get_request_journey', { requestId: lostId });
        expect(journey.text).toContain('- {{orderNumber}}: nothing defines it.');
        expect(sends).toBe(0);
      });

      await test.step('A project is linked, and the agent takes the user to the missing requests without creating any', async () => {
        const projectDir = path.join(await createTmpDir('agent-review-project'), 'api');
        fs.mkdirSync(projectDir, { recursive: true });
        fs.writeFileSync(path.join(projectDir, 'openapi.json'), JSON.stringify({
          openapi: '3.0.0', info: { title: 'api', version: '1' }, paths: { '/users/{id}': { get: {}, patch: {} }, '/orders/{id}': { get: {} }, '/invoices': { get: {} } }
        }));
        await electronApp.evaluate(({ dialog }, folder) => {
          (dialog as any).originalShowOpenDialog = dialog.showOpenDialog;
          dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
        }, projectDir);
        try {
          await openCollectionSettings(page, 'agentreview');
          await projectRoutes.link().click();
          await expect(projectRoutes.driftToggle()).toBeVisible();
        } finally {
          await electronApp.evaluate(({ dialog }) => {
            dialog.showOpenDialog = (dialog as any).originalShowOpenDialog;
          });
        }

        await openRequest(page, 'agentreview', 'profile', { persist: true });
        const before = filesOnDisk();
        const { text } = await callTool('propose_missing_requests');
        expect(text).toContain('Nothing is created yet');
        await expect(toast.byMessage('Your agent proposes creating 2 missing requests in «agentreview».')).toBeVisible();
        await expect(page.getByTestId('code-drift-create')).toBeVisible();
        await expect(page.getByTestId('create-requests-modal')).toHaveCount(0);
        await page.screenshot({ path: test.info().outputPath('propose-missing-requests.png') });
        expect(filesOnDisk()).toEqual(before);

        await page.getByTestId('code-drift-create').click();
        await page.getByTestId('create-requests-modal-submit-btn').click();
        await expect.poll(() => filesOnDisk().length).toBeGreaterThan(before.length);
        expect(sends).toBe(0);
      });

      await test.step('A test made from the good response waits, unsaved, in Tests', async () => {
        await openRequest(page, 'agentreview', 'profile', { persist: true });
        await sendRequestAndWaitForResponse(page, 200, { timeout: 30000 });
        const onDisk = contentsOf('profile');
        const { text, isError } = await callTool('propose_response_test', { checkValues: true });
        expect(isError).toBe(false);
        expect(text).toContain('It also expects the same value in these fields: "name".');
        expect(text).not.toContain('Ada');
        await expect(toast.byMessage('Your agent proposed a test for «profile»')).toBeVisible();
        await expect(tabs.draftIndicator()).toBeVisible();
        await expect(page.locator('.CodeMirror').filter({ hasText: 'The answer is still right' })).toBeVisible();
        await page.screenshot({ path: test.info().outputPath('propose-response-test.png') });
        expect(contentsOf('profile')).toBe(onDisk);
        expect(sends).toBe(1);

        // Only what the user saves reaches the disk, and never the secret of the response.
        await saveRequest(page);
        await expect.poll(() => contentsOf('profile')).toContain('The answer is still right');
        expect(contentsOf('profile')).toContain('Ada');
        expect(contentsOf('profile')).not.toContain('supersecret123');
        await sendRequestAndWaitForResponse(page, 200, { timeout: 30000 });
        await expect(page.getByRole('tab', { name: /^Tests/ }).last()).toBeVisible();
      });
    } finally {
      await turnOffAgentServer(page).catch(() => {});
      api.closeAllConnections();
      await new Promise((resolve) => api.close(resolve));
    }
  });
});
