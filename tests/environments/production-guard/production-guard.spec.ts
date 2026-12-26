import fs from 'fs';
import http from 'http';
import path from 'path';
import type { AddressInfo } from 'net';
import { test, expect, ElectronApplication } from '../../../playwright';
import {
  buildCommonLocators,
  closeAllCollections,
  openCollection,
  openCollectionFromPath,
  openEnvironmentSelector,
  openRequest,
  runCollection,
  selectEnvironment,
  waitForCollectionMount
} from '../../utils/page';

const COLLECTION = 'guarded-shop';

const writeCollection = (folder: string, port: number) => {
  const files: Record<string, string> = {
    'bruno.json': JSON.stringify({ version: '1', name: COLLECTION, type: 'collection' }),
    'environments/prod.bru': `vars {\n  host: http://127.0.0.1:${port}\n}\n`,
    'environments/local.bru': `vars {\n  host: http://127.0.0.1:${port}\n}\n`,
    'read.bru': 'meta {\n  name: read\n  type: http\n  seq: 1\n}\n\nget {\n  url: {{host}}/orders\n  body: none\n  auth: none\n}\n',
    'remove.bru': 'meta {\n  name: remove\n  type: http\n  seq: 2\n}\n\ndelete {\n  url: {{host}}/orders/1?key=supersecret\n  body: none\n  auth: none\n}\n',
    'login.bru': 'meta {\n  name: login\n  type: http\n  seq: 3\n}\n\nget {\n  url: {{host}}/me\n  body: none\n  auth: none\n}\n\nscript:pre-request {\n  await bru.sendRequest({ method: \'POST\', url: bru.interpolate(\'{{host}}/login\') });\n}\n',
    'axios.bru': 'meta {\n  name: axios\n  type: http\n  seq: 4\n}\n\nget {\n  url: {{host}}/me\n  body: none\n  auth: none\n}\n\nscript:pre-request {\n  const axios = require(\'axios\');\n  await axios.delete(bru.interpolate(\'{{host}}/orders/2\'));\n}\n'
  };
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    fs.writeFileSync(path.join(folder, name), content);
  }
};

// Answers the native question for the user, and keeps what it said.
const answerDialogs = (electronApp: ElectronApplication, accept: boolean) =>
  electronApp.evaluate(({ dialog }, { accept }) => {
    const asked: string[] = [];
    (globalThis as any).productionQuestions = asked;
    dialog.showMessageBox = (async (_window: unknown, options: Electron.MessageBoxOptions) => {
      asked.push(`${options.message}\n${options.detail}`);
      return { response: accept ? 0 : 1, checkboxChecked: false };
    }) as typeof dialog.showMessageBox;
  }, { accept });

const questions = (electronApp: ElectronApplication) => electronApp.evaluate(() => (globalThis as any).productionQuestions as string[]);

test.describe('Environments marked as production', () => {
  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('nothing that can change data goes out without the user\'s yes', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(2 * 60 * 1000);
    const received: string[] = [];
    const api = http.createServer((req, res) => {
      received.push(`${req.method} ${req.url?.split('?')[0]}`);
      res.end('ok');
    });
    await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
    const folder = path.join(await createTmpDir('production-guard'), COLLECTION);
    writeCollection(folder, (api.address() as AddressInfo).port);
    const { environment, response } = buildCommonLocators(page);
    const send = async (name: string) => {
      await openRequest(page, COLLECTION, name, { persist: true });
      await page.getByTestId('send-arrow-icon').click();
    };

    try {
      await test.step('Mark the environment: the selector shows it', async () => {
        await openCollectionFromPath(page, electronApp, folder);
        await waitForCollectionMount(page, COLLECTION);
        await openCollection(page, COLLECTION);
        await openRequest(page, COLLECTION, 'read', { persist: true });
        await selectEnvironment(page, 'prod', 'collection');
        await openEnvironmentSelector(page);
        await environment.configureButton().click();
        await expect(environment.productionToggle()).toHaveAttribute('aria-pressed', 'false');
        await environment.productionToggle().click();
        await expect(environment.productionToggle()).toHaveAttribute('aria-pressed', 'true');
        await expect(environment.selector().locator('[data-production]')).toHaveText('prod');
        await page.screenshot({ path: test.info().outputPath('marked.png') });
      });

      await test.step('A read goes out without a question; a refused DELETE never leaves', async () => {
        await answerDialogs(electronApp, false);
        await send('read');
        await expect(response.statusCode()).toContainText('200');
        await send('remove');
        await expect(page.getByText('Not sent: you did not confirm it for production.').first()).toBeVisible();
        await page.screenshot({ path: test.info().outputPath('refused.png') });
        expect(received).toEqual(['GET /orders']);
        const [question, ...others] = await questions(electronApp);
        expect(question).toContain('Send DELETE to production (prod)?');
        expect(question).not.toContain('supersecret');
        expect(others).toEqual([]);
      });

      await test.step('A POST of a script is asked for too, and stops the request when refused', async () => {
        await send('login');
        await expect.poll(() => questions(electronApp)).toHaveLength(2);
        expect((await questions(electronApp))[1]).toContain('A script wants to send POST to production (prod)');
        expect(received).toEqual(['GET /orders']);
      });

      await test.step('So is what a script sends with axios', async () => {
        await send('axios');
        await expect.poll(() => questions(electronApp)).toHaveLength(3);
        expect((await questions(electronApp))[2]).toContain('A script wants to send DELETE to production (prod)');
        expect(received).toEqual(['GET /orders']);
      });

      await test.step('Accepted, it goes out', async () => {
        await answerDialogs(electronApp, true);
        await send('remove');
        await expect(response.statusCode()).toContainText('200');
        expect(received).toEqual(['GET /orders', 'DELETE /orders/1']);
      });

      await test.step('A run asks once for everything it sends', async () => {
        await answerDialogs(electronApp, true);
        received.length = 0;
        await runCollection(page, COLLECTION);
        await expect.poll(() => received).toEqual(['GET /orders', 'DELETE /orders/1', 'POST /login', 'GET /me', 'DELETE /orders/2', 'GET /me']);
        expect(await questions(electronApp)).toHaveLength(1);
      });

      await test.step('Outside production nothing is asked', async () => {
        await answerDialogs(electronApp, false);
        received.length = 0;
        await openRequest(page, COLLECTION, 'remove', { persist: true });
        await selectEnvironment(page, 'local', 'collection');
        await send('remove');
        await expect.poll(() => received).toEqual(['DELETE /orders/1']);
        expect(await questions(electronApp)).toEqual([]);
      });
    } finally {
      await new Promise((resolve) => api.close(resolve));
    }
  });
});
