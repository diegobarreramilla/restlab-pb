import { closeElectronApp, expect, test } from '../../playwright';
import { buildRunnerLocators, openCollection, openRunnerTab, waitForReadyPage } from '../utils/page';
import { startLocalServer } from '../utils/local-server';
import * as fs from 'fs';
import * as path from 'path';

const COLLECTION = 'kept-runs';

test('The requests chosen for a run and their order are kept when the app closes', async ({ launchElectronApp, createTmpDir }) => {
  const calls: string[] = [];
  const server = await startLocalServer((req, res) => {
    calls.push(req.url || '');
    res.end('{}');
  });

  const collectionPath = path.join(await createTmpDir('runner-choice'), COLLECTION);
  fs.mkdirSync(collectionPath, { recursive: true });
  const addRequest = (file: string, name: string, seq: number, script = '') => fs.writeFileSync(
    path.join(collectionPath, file),
    `meta {\n  name: ${name}\n  type: http\n  seq: ${seq}\n}\n\nget {\n  url: ${server.url}/${name}\n  body: none\n  auth: none\n}\n${script}`
  );
  fs.writeFileSync(path.join(collectionPath, 'bruno.json'), JSON.stringify({ version: '1', name: COLLECTION, type: 'collection' }));
  addRequest('orders.bru', 'orders', 1, '\nheaders {\n  x-token: {{token}}\n}\n');
  addRequest('ping.bru', 'ping', 2);
  addRequest('login.bru', 'login', 3, '\nvars:post-response {\n  token: res.body.token\n}\n');

  const userDataPath = await createTmpDir('runner-choice-user-data');
  fs.writeFileSync(path.join(userDataPath, 'preferences.json'), JSON.stringify({
    lastOpenedCollections: [collectionPath],
    preferences: { onboarding: { hasLaunchedBefore: true, hasSeenWelcomeModal: true } }
  }));

  const openRunner = async () => {
    const app = await launchElectronApp({ userDataPath });
    const page = await waitForReadyPage(app);
    await openCollection(page, COLLECTION);
    await openRunnerTab(page, COLLECTION);
    return { app, page, runner: buildRunnerLocators(page) };
  };
  const close = async ({ app, page }: Awaited<ReturnType<typeof openRunner>>) => {
    // The snapshot is saved a second after the last change
    await page.waitForTimeout(2000);
    await closeElectronApp(app);
  };

  try {
    await test.step('Sort the run and leave one request out', async () => {
      const session = await openRunner();
      await expect(session.runner.configCounter()).toHaveText('3 of 3 selected');
      await session.page.getByTestId('runner-sort').click();
      await session.runner.requestItems().filter({ hasText: 'ping' }).locator('.checkbox-container').click();
      await expect(session.runner.configCounter()).toHaveText('2 of 3 selected');
      await close(session);
    });

    await test.step('Both are there after a restart, also after running it', async () => {
      const session = await openRunner();
      const { runner } = session;
      await expect(runner.configCounter()).toHaveText('2 of 3 selected');
      await expect(runner.requestItems()).toContainText(['login', 'orders', 'ping']);

      await runner.runCollectionButton().click();
      await expect.poll(() => calls).toEqual(['/login', '/orders']);
      await runner.resetButton().click();
      await expect(runner.configCounter()).toHaveText('2 of 3 selected');
      await expect(runner.requestItems()).toContainText(['login', 'orders', 'ping']);
    });
  } finally {
    server.close();
  }
});
