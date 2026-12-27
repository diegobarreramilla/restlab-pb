import { expect, test } from '../../playwright';
import { closeAllCollections, openCollection, openRequest, selectEnvironment } from '../utils/page';
import { startLocalServer } from '../utils/local-server';
import * as fs from 'fs';
import * as path from 'path';

const COLLECTION = 'expiring-shop';

const bru = (name: string, method: string, url: string, rest: string, auth = 'none') =>
  `meta {\n  name: ${name}\n  type: http\n}\n\n${method} {\n  url: ${url}\n  body: none\n  auth: ${auth}\n}\n\n${rest}\n`;

test('A rejected token is renewed with one click, and the request is sent again with the new one', async ({ launchElectronApp, createTmpDir }) => {
  // Each login gives another token and the one before stops being accepted.
  let logins = 0;
  const calls: string[] = [];
  const server = await startLocalServer((req, res) => {
    calls.push(`${req.method} ${req.url} ${req.headers.authorization || ''}`.trim());
    const isLogin = req.url === '/login';
    if (isLogin) logins += 1;
    const accepted = isLogin || (logins > 0 && req.headers.authorization === `Bearer token-${logins}`);
    res.writeHead(accepted ? 200 : 401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(isLogin ? { token: `token-${logins}` } : { accepted }));
  });

  const collectionPath = path.join(await createTmpDir('renew-credentials'), COLLECTION);
  fs.mkdirSync(path.join(collectionPath, 'environments'), { recursive: true });
  const files = {
    'bruno.json': JSON.stringify({ version: '1', name: COLLECTION, type: 'collection' }),
    'environments/Local.bru': `vars {\n  host: ${server.url}\n}\n`,
    'Log in.bru': bru('Log in', 'post', '{{host}}/login', 'vars:post-response {\n  token: res.body.token\n}'),
    'Orders.bru': bru('Orders', 'get', '{{host}}/orders', 'auth:bearer {\n  token: {{token}}\n}', 'bearer')
  };
  Object.entries(files).forEach(([name, content]) => fs.writeFileSync(path.join(collectionPath, name), content));

  const userDataPath = await createTmpDir('renew-credentials-user-data');
  fs.writeFileSync(path.join(userDataPath, 'preferences.json'), JSON.stringify({
    lastOpenedCollections: [collectionPath],
    preferences: { onboarding: { hasLaunchedBefore: true, hasSeenWelcomeModal: true } }
  }));
  const app = await launchElectronApp({ userDataPath });
  const page = await app.firstWindow();
  await page.locator('[data-app-state="loaded"]').waitFor({ timeout: 30000 });

  try {
    await openCollection(page, COLLECTION);
    await openRequest(page, COLLECTION, 'Orders', { persist: true });
    await selectEnvironment(page, 'Local');
    const renew = page.getByTestId('renew-credentials');
    const status = page.getByTestId('response-status-code');

    await test.step('With no token yet', async () => {
      await page.getByTestId('send-arrow-icon').click();
      await expect(status).toContainText('401');
      await expect(renew).toHaveText('Send “Log in” and repeat');
      await renew.click();
      await expect(status).toContainText('200');
      expect(calls.slice(-2)).toEqual(['POST /login', 'GET /orders Bearer token-1']);
    });

    await test.step('With one the server stopped accepting', async () => {
      logins += 1;
      await page.getByTestId('send-arrow-icon').click();
      await expect(status).toContainText('401');
      await renew.click();
      await expect(status).toContainText('200');
      expect(calls.slice(-2)).toEqual(['POST /login', 'GET /orders Bearer token-3']);
      await expect(renew).toHaveCount(0);
    });
  } finally {
    await closeAllCollections(page);
    server.close();
  }
});
