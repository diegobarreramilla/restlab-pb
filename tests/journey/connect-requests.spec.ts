import { expect, test } from '../../playwright';
import { closeAllCollections, openCollection, openRequest, selectEnvironment } from '../utils/page';
import { buildCommonLocators } from '../utils/page/locators';
import { startLocalServer } from '../utils/local-server';
import * as fs from 'fs';
import * as path from 'path';

const COLLECTION = 'unconnected-shop';

const bru = (name: string, method: string, url: string, rest = '', { auth = 'none', body = 'none' } = {}) =>
  `meta {\n  name: ${name}\n  type: http\n}\n\n${method} {\n  url: ${url}\n  body: ${body}\n  auth: ${auth}\n}\n\n${rest}\n`;

test('The fixed values that another response has are found, reviewed, connected and saved together', async ({ launchElectronApp, createTmpDir }) => {
  const calls: string[] = [];
  const server = await startLocalServer((req, res) => {
    calls.push(`${req.method} ${req.url}`);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/login' ? { token: 'tok-9f8e7d' } : { id: 'ord-8841', customerId: 7 }));
  });

  const collectionPath = path.join(await createTmpDir('connect-requests'), COLLECTION);
  fs.mkdirSync(path.join(collectionPath, 'environments'), { recursive: true });
  const bearer = 'auth:bearer {\n  token: tok-9f8e7d\n}';
  const files = {
    'bruno.json': JSON.stringify({ version: '1', name: COLLECTION, type: 'collection' }),
    'environments/Local.bru': `vars {\n  host: ${server.url}\n}\n`,
    'Log in.bru': bru('Log in', 'post', '{{host}}/login'),
    'Create order.bru': bru('Create order', 'post', '{{host}}/orders', bearer, { auth: 'bearer' }),
    'Read order.bru': bru('Read order', 'get', '{{host}}/orders/ord-8841', bearer, { auth: 'bearer' }),
    'Notify.bru': bru('Notify', 'post', '{{host}}/notify', 'body:json {\n  {\n    "customerId": 3\n  }\n}', { body: 'json' })
  };
  Object.entries(files).forEach(([name, content]) => fs.writeFileSync(path.join(collectionPath, name), content));
  const read = (name: string) => fs.readFileSync(path.join(collectionPath, `${name}.bru`), 'utf8');

  const userDataPath = await createTmpDir('connect-requests-user-data');
  fs.writeFileSync(path.join(userDataPath, 'preferences.json'), JSON.stringify({
    lastOpenedCollections: [collectionPath],
    preferences: { onboarding: { hasLaunchedBefore: true, hasSeenWelcomeModal: true } }
  }));
  const app = await launchElectronApp({ userDataPath });
  const page = await app.firstWindow();
  await page.locator('[data-app-state="loaded"]').waitFor({ timeout: 30000 });

  try {
    await openCollection(page, COLLECTION);
    for (const [index, name] of ['Log in', 'Create order'].entries()) {
      await openRequest(page, COLLECTION, name, { persist: true });
      if (index === 0) await selectEnvironment(page, 'Local');
      await page.getByTestId('send-arrow-icon').click();
      await expect(page.getByTestId('response-status-code')).toContainText('200');
    }
    const sent = calls.length;

    await test.step('Review them: the doubtful one starts unchosen, and no token is shown', async () => {
      await buildCommonLocators(page).titleBar.moduleNavItem('journey').click();
      await expect(page.getByTestId('journey-connections')).toHaveText('4 possible connections');
      await page.getByTestId('journey-connections').click();
      const modal = page.getByTestId('journey-connections-modal');
      await expect(modal.getByTestId('journey-connection')).toHaveCount(4);
      await expect(modal.getByTestId('journey-connection').filter({ hasText: 'Doubtful' })).toContainText('Notify');
      await expect(modal).not.toContainText('tok-9f8e7d');
      await modal.getByRole('button', { name: 'Connect 3' }).click();
    });

    await test.step('They are joined in the map, and written only when saved', async () => {
      await expect(page.getByTestId('journey-card')).toHaveCount(3);
      await expect(page.getByTestId('journey-connections')).toHaveText('1 possible connection');
      expect(read('Read order')).toContain('/orders/ord-8841');
      await page.getByTestId('journey-save-connected').click();
      await expect(page.getByTestId('journey-save-connected')).toHaveCount(0);
      await expect.poll(() => read('Read order')).toContain('{{host}}/orders/{{orderId}}');
      expect(read('Read order')).toContain('token: {{token}}');
      expect(read('Create order')).toContain('orderId: res.body.id');
      expect(read('Log in')).toContain('token: res.body.token');
      expect(read('Notify')).toContain('"customerId": 3');
      expect(calls).toHaveLength(sent);
    });
  } finally {
    await closeAllCollections(page);
    server.close();
  }
});
