import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { test, expect } from '../../../playwright';
import { buildCommonLocators, closeAllCollections, createCollection, createRequest, openCollectionSettings } from '../../utils/page';
import { stubOpenDirectoryDialog } from '../../utils/stubs';

const APP_SOURCE = `const express = require('express');
const app = express();
app.get('/users', list);
`;

const DESCRIPTION = {
  openapi: '3.0.0',
  info: { title: 'Shop', version: '1' },
  paths: {
    '/users': { get: { parameters: [{ name: 'page', in: 'query', required: true, schema: { type: 'integer' } }], responses: {} } }
  }
};

test.describe('The description of a linked project\'s server', () => {
  test('is read when the user asks, says what each route takes, and leaves the code to say which routes there are', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(2 * 60 * 1000);
    const locators = buildCommonLocators(page).projectRoutes;
    const collectionsDir = await createTmpDir('server-description-collections');
    const projectDir = path.join(await createTmpDir('server-description-code'), 'shop-api');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ name: 'shop-api', dependencies: { express: '^4.18.0' } }));
    fs.writeFileSync(path.join(projectDir, 'app.js'), APP_SOURCE);

    const received: string[] = [];
    const server = http.createServer((req, res) => {
      received.push(`${req.method} ${req.url}`);
      const isDescription = req.url === '/openapi.json';
      res.writeHead(isDescription ? 200 : 404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(isDescription ? DESCRIPTION : {}));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as net.AddressInfo;
    const origin = `http://127.0.0.1:${port}`;

    const restoreDialog = await stubOpenDirectoryDialog(electronApp, [projectDir]);

    try {
      await test.step('The code alone finds nothing wrong, and no server is asked', async () => {
        await createCollection(page, 'described-shop', collectionsDir);
        await createRequest(page, 'all users', 'described-shop', { url: `${origin}/users` });
        await openCollectionSettings(page, 'described-shop');
        await locators.link().click();
        await expect(locators.summary()).toHaveText('shop-api · 1 route read from the code (Express)');
        await expect(locators.driftToggle()).toHaveCount(0);
        expect(received).toEqual([]);
      });

      await test.step('The address the requests use is proposed, and reading it brings what each route takes', async () => {
        await locators.toggle().click();
        await locators.serverOpen().click();
        await expect(locators.serverAddress()).toHaveValue(origin);
        await locators.serverRead().click();
        await expect(locators.serverSource()).toContainText(`${origin}/openapi.json`);
        await expect(locators.summary()).toHaveText('shop-api · 1 route from the code and its server\'s description');
        await expect(locators.driftToggle()).toHaveText('1 difference with the project\'s routes');
        expect(received).toEqual(['GET /openapi.json']);
      });

      await test.step('A route written afterwards is there without asking the server again', async () => {
        fs.writeFileSync(path.join(projectDir, 'app.js'), `${APP_SOURCE}app.post('/orders', create);\n`);
        await expect(locators.summary()).toContainText('2 routes', { timeout: 20000 });
        expect(received).toEqual(['GET /openapi.json']);
      });

      await test.step('It can be left aside', async () => {
        await locators.serverForget().click();
        await expect(locators.summary()).toHaveText('shop-api · 2 routes read from the code (Express)');
        await expect(locators.serverSource()).toHaveCount(0);
      });
    } finally {
      server.close();
      await restoreDialog();
      await closeAllCollections(page);
    }
  });
});
