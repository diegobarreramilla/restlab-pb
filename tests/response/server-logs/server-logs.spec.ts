import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { test, expect } from '../../../playwright';
import { answerOpenDialogWith, buildServerLogsLocators, createCollection, createRequest, openCollectionSettings, openRequest, selectResponsePaneTab } from '../../utils/page';

const listen = (server: http.Server) =>
  new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as net.AddressInfo).port)));

// A local API that writes its log to a file, the way a real one would, so nothing here touches the network.
// While it answers, another client's request is logged too, as happens on a busy server.
const startApi = async (logFile: string) => {
  const api = http.createServer((req, res) => {
    const requestId = req.headers['x-request-id'] || '-';
    fs.appendFileSync(logFile, `GET ${req.url} request=${requestId}\nGET /health request=someone-else\nError: user 7 not found request=${requestId}\n    at getUser (/app/src/users.js:42:7)\n`);
    res.writeHead(500);
    res.end('{"error":"internal"}');
  });
  const port = await listen(api);
  return { port, stop: () => api.close() };
};

test.describe('What the server logged, next to the response', () => {
  test('a collection with a log file shows the lines of each send, marks errors and can pick out its own request', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(3 * 60 * 1000);
    const collectionsDir = await createTmpDir('server-logs-collections');
    const logFile = path.join(await createTmpDir('server-logs-file'), 'api.log');
    fs.writeFileSync(logFile, 'GET /old request=- (written before RestLab looked)\n');
    const api = await startApi(logFile);
    const logs = buildServerLogsLocators(page);

    const send = async () => {
      await page.getByTestId('send-arrow-icon').click();
      await expect(page.getByTestId('response-status-code')).toContainText('500', { timeout: 30000 });
    };

    await createCollection(page, 'shop', collectionsDir);
    await createRequest(page, 'user', 'shop', { url: `http://127.0.0.1:${api.port}/users/7` });
    const restoreDialog = await answerOpenDialogWith(electronApp, logFile);

    try {
      await test.step('Without a log source there is no Server tab', async () => {
        await openRequest(page, 'shop', 'user', { persist: true });
        await send();
        await expect(page.getByTestId('responsive-tab-headers')).toBeVisible();
        await expect(logs.tab()).toHaveCount(0);
      });

      await test.step('The collection overview takes a log file', async () => {
        await openCollectionSettings(page, 'shop');
        await logs.setup().click();
        await logs.chooseFile().click();
        await expect(logs.summary()).toHaveText('Server logs · file api.log');
      });

      await test.step('A send shows only what the server wrote while answering it, with the error marked', async () => {
        await openRequest(page, 'shop', 'user', { persist: true });
        await send();
        await selectResponsePaneTab(page, 'Server');
        await expect(logs.lines()).toHaveCount(4);
        await expect(logs.lines().nth(0)).toContainText('GET /users/7 request=-');
        await expect(logs.lines().nth(2)).toHaveClass(/is-error/);
        await expect(logs.lines().nth(0)).not.toHaveClass(/is-error/);
        await expect(logs.panel()).not.toContainText('written before RestLab looked');
        await expect(logs.location()).toHaveText('/app/src/users.js:42:7');
      });

      await test.step('With the request id on, the request carries it and the tab picks out its lines', async () => {
        await openCollectionSettings(page, 'shop');
        await logs.toggle().click();
        await logs.requestIdOption().check();

        await openRequest(page, 'shop', 'user', { persist: true });
        await send();
        await selectResponsePaneTab(page, 'Server');
        await expect(page.getByText('Only the 3 lines that mention this request')).toBeVisible({ timeout: 10000 });
        await expect(logs.lines()).toHaveCount(3);
        await expect(logs.panel()).not.toContainText('someone-else');
        await expect(logs.lines().nth(0)).not.toContainText('request=-');
        await expect(logs.lines().nth(2)).toContainText('at getUser');

        const savedFiles = fs.readdirSync(path.join(collectionsDir, 'shop'), { recursive: true }) as string[];
        for (const file of savedFiles.filter((name) => /\.(yml|bru)$/.test(name))) {
          expect(fs.readFileSync(path.join(collectionsDir, 'shop', file), 'utf8')).not.toContain('X-Request-Id');
        }

        await logs.onlyThisRequest().uncheck();
        await expect(logs.lines()).toHaveCount(4);
        await expect(logs.panel()).toContainText('request=someone-else');
      });

      await test.step('Removing the source takes the tab away again', async () => {
        await openCollectionSettings(page, 'shop');
        await logs.toggle().click();
        await logs.remove().click();
        await expect(logs.setup()).toBeVisible();

        await openRequest(page, 'shop', 'user', { persist: true });
        await send();
        await expect(logs.tab()).toHaveCount(0);
      });
    } finally {
      await restoreDialog();
      api.stop();
    }
  });
});
