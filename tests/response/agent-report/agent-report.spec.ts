import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { execFileSync } from 'child_process';
import { test, expect } from '../../../playwright';
import {
  buildAgentReportLocators,
  buildServerLogsLocators,
  closeAllCollections,
  createCollection,
  createRequest,
  openAgentReportFromMenu,
  openCollectionSettings,
  openRequest,
  sendRequestAndWaitForResponse
} from '../../utils/page';
import { stubOpenDirectoryDialog, stubSaveDialog } from '../../utils/stubs';

const listen = (server: net.Server) =>
  new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as net.AddressInfo).port)));

// A local API that fails and writes its log to a file, so nothing here touches the network.
const startApi = async (logFile: string) => {
  const api = http.createServer((req, res) => {
    fs.appendFileSync(logFile, `GET ${req.url}\nError: user 7 not found\n    at getUser (/app/src/routes/users.js:4:20)\n`);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end('{"error":"user 7 not found"}');
  });
  const port = await listen(api);
  const stop = () => new Promise<void>((resolve) => {
    api.closeAllConnections();
    api.close(() => resolve());
  });
  return { port, stop };
};

const closedPort = async () => {
  const server = net.createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
};

// The backend's source, in a Git repository, so the package can say where the route is and who last touched it.
const makeProject = (projectDir: string) => {
  fs.mkdirSync(path.join(projectDir, 'src', 'routes'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ name: 'shop-api', dependencies: { express: '^4.18.0' } }));
  fs.writeFileSync(path.join(projectDir, 'src', 'app.js'), `const express = require('express');\nconst app = express();\napp.use('/users', require('./routes/users'));\napp.listen(3000);\n`);
  fs.writeFileSync(path.join(projectDir, 'src', 'routes', 'users.js'), `const router = require('express').Router();\n\nrouter.get('/:id', getUser);\n\nmodule.exports = router;\n`);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: projectDir, stdio: 'pipe' });
  git('init', '-q');
  git('-c', 'user.name=Ann', '-c', 'user.email=ann@example.com', '-c', 'commit.gpgsign=false', 'add', '.');
  git('-c', 'user.name=Ann', '-c', 'user.email=ann@example.com', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Look users up by id');
};

test.describe('Copy for agent', () => {
  test('the package of a failed request carries what was sent, the response, the server lines and the code, without secrets', async ({ page, electronApp, createTmpDir, installFakeClipboard }) => {
    test.setTimeout(3 * 60 * 1000);
    const collectionsDir = await createTmpDir('agent-report-collections');
    const workDir = await createTmpDir('agent-report-work');
    const projectDir = path.join(workDir, 'shop-api');
    const logFile = path.join(workDir, 'api.log');
    const savedFile = path.join(workDir, 'saved.md');
    makeProject(projectDir);
    fs.writeFileSync(logFile, '');
    const api = await startApi(logFile);
    const deadPort = await closedPort();

    const report = buildAgentReportLocators(page);
    const logs = buildServerLogsLocators(page);
    const clipboard = await installFakeClipboard(page);

    await createCollection(page, 'shop', collectionsDir);
    await createRequest(page, 'user', 'shop', { url: `http://127.0.0.1:${api.port}/users/7?api_key=supersecret123` });
    await createRequest(page, 'offline', 'shop', { url: `http://127.0.0.1:${deadPort}/users/7` });

    let restoreOpenDialog = await stubOpenDirectoryDialog(electronApp, [projectDir]);
    const restoreSaveDialog = await stubSaveDialog(electronApp, savedFile);

    try {
      await test.step('The collection is linked to its project and to the log file of its server', async () => {
        await openCollectionSettings(page, 'shop');
        await page.getByTestId('project-routes-link').click();
        await expect(page.getByTestId('project-routes-summary')).toContainText('shop-api');

        await restoreOpenDialog();
        restoreOpenDialog = await stubOpenDirectoryDialog(electronApp, [logFile]);
        await logs.setup().click();
        await logs.chooseFile().click();
        await expect(logs.summary()).toHaveText('Server logs · file api.log');
      });

      await test.step('From the response menu, the package shows everything an agent needs, with the key hidden', async () => {
        await openRequest(page, 'shop', 'user', { persist: true });
        await sendRequestAndWaitForResponse(page, 500, { timeout: 30000 });
        await expect.poll(() => fs.readFileSync(logFile, 'utf8')).toContain('user 7 not found');
        await openAgentReportFromMenu(page);

        const text = report.text();
        await expect(text).toContainText('# Request to look at: shop / user');
        await expect(text).toContainText(`GET http://127.0.0.1:${api.port}/users/7?api_key=<redacted>`);
        await expect(text).toContainText('500 Internal Server Error');
        await expect(text).toContainText('"error": "user 7 not found"');
        await expect(text).toContainText('Error: user 7 not found');
        await expect(text).toContainText('Route GET /users/:id is declared at src/routes/users.js:3.');
        await expect(text).toContainText('"Look users up by id" by Ann');
        await expect(text).not.toContainText('supersecret123');
        await expect(report.hidden()).toContainText('hidden in');
      });

      await test.step('Copy puts exactly that text on the clipboard', async () => {
        const shown = await report.text().textContent();
        await report.copy().click();
        await expect(report.text()).toBeHidden();
        expect(await clipboard.copiedText()).toBe(shown);
        expect(await clipboard.copiedText()).not.toContain('supersecret123');
      });

      await test.step('A request that got no answer offers it from its failure card, and it can be saved as a file', async () => {
        await openRequest(page, 'shop', 'offline', { persist: true });
        await page.getByTestId('send-arrow-icon').click();
        await expect(page.getByTestId('failure-explanation')).toHaveAttribute('data-kind', 'connection-refused', { timeout: 30000 });

        await report.failureLink().click();
        await expect(report.text()).toContainText('No response.');
        await expect(report.text()).toContainText('Failure kind: connection-refused');
        await expect(report.hidden()).toHaveText('No secret values were found.');

        await report.save().click();
        await expect(report.text()).toBeHidden();
        await expect.poll(() => fs.existsSync(savedFile)).toBe(true);
        expect(fs.readFileSync(savedFile, 'utf8')).toContain('Failure kind: connection-refused');
      });
    } finally {
      await restoreOpenDialog();
      await restoreSaveDialog();
      await api.stop();
      await closeAllCollections(page);
    }
  });
});
