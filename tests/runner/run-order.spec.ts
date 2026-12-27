import { expect, test } from '../../playwright';
import { buildRunnerLocators, closeAllCollections, openCollection, openRunnerTab } from '../utils/page';
import { startLocalServer } from '../utils/local-server';
import * as fs from 'fs';
import * as path from 'path';

const COLLECTION = 'unordered-shop';

test('A request that runs before the one that gives it a value is noticed and put in order', async ({ launchElectronApp, createTmpDir }) => {
  const calls: string[] = [];
  const server = await startLocalServer((req, res) => {
    calls.push(`${req.method} ${req.url} ${req.headers['x-token'] || ''}`.trim());
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ token: 'tok-1' }));
  });

  const collectionPath = path.join(await createTmpDir('run-order'), COLLECTION);
  fs.mkdirSync(collectionPath, { recursive: true });
  const bru = (name: string, seq: number, method: string, route: string, rest: string) =>
    `meta {\n  name: ${name}\n  type: http\n  seq: ${seq}\n}\n\n${method} {\n  url: ${server.url}${route}\n  body: none\n  auth: none\n}\n\n${rest}\n`;
  const files = {
    'bruno.json': JSON.stringify({ version: '1', name: COLLECTION, type: 'collection' }),
    'Create order.bru': bru('Create order', 1, 'post', '/orders', 'headers {\n  x-token: {{token}}\n}'),
    'Ping.bru': bru('Ping', 2, 'get', '/ping', ''),
    'Log in.bru': bru('Log in', 3, 'post', '/login', 'vars:post-response {\n  token: res.body.token\n}')
  };
  Object.entries(files).forEach(([name, content]) => fs.writeFileSync(path.join(collectionPath, name), content));

  const userDataPath = await createTmpDir('run-order-user-data');
  fs.writeFileSync(path.join(userDataPath, 'preferences.json'), JSON.stringify({
    lastOpenedCollections: [collectionPath],
    preferences: { onboarding: { hasLaunchedBefore: true, hasSeenWelcomeModal: true } }
  }));
  const app = await launchElectronApp({ userDataPath });
  const page = await app.firstWindow();
  await page.locator('[data-app-state="loaded"]').waitFor({ timeout: 30000 });

  try {
    const runner = buildRunnerLocators(page);
    await openCollection(page, COLLECTION);
    await openRunnerTab(page, COLLECTION);
    const notice = page.getByTestId('runner-order-notice');

    await test.step('Only what is in the run counts', async () => {
      await expect(notice).toContainText('“Create order” runs before “Log in”, which gives it token.');
      await runner.selectAllButton().click();
      await expect(notice).toHaveCount(0);
      await runner.selectAllButton().click();
      await expect(notice).toBeVisible();
    });

    await test.step('Sort it and run it', async () => {
      await page.getByTestId('runner-sort').click();
      await expect(notice).toHaveCount(0);
      await expect(runner.requestItems()).toContainText(['Log in', 'Create order', 'Ping']);
      await runner.runCollectionButton().click();
      await expect.poll(() => calls).toEqual(['POST /login', 'POST /orders tok-1', 'GET /ping']);
    });
  } finally {
    await closeAllCollections(page);
    server.close();
  }
});
