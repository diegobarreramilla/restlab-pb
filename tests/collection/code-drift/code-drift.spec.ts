import { execFileSync } from 'child_process';
import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { test, expect } from '../../../playwright';
import { buildCommonLocators, closeAllCollections, createCollection, createRequest, openCollectionSettings, saveRequest } from '../../utils/page';

const APP_SOURCE = `const express = require('express');
const usersRouter = require('./routes/users');

const app = express();
app.use('/api/users', usersRouter);
app.listen(3000);
`;

const USERS_SOURCE = `const router = require('express').Router();

router.get('/', list);
router.get('/:userId', one);

module.exports = router;
`;

test.describe('Differences between a collection and the code of its project', () => {
  test('the overview lists them, follows the code and opens the request, without changing any file', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(3 * 60 * 1000);
    const common = buildCommonLocators(page);
    const locators = common.projectRoutes;
    const collectionsDir = await createTmpDir('code-drift-collections');
    const projectDir = path.join(await createTmpDir('code-drift-code'), 'shop-api');
    fs.mkdirSync(path.join(projectDir, 'src', 'routes'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ name: 'shop-api', dependencies: { express: '^4.18.0' } }));
    fs.writeFileSync(path.join(projectDir, 'src', 'app.js'), APP_SOURCE);
    fs.writeFileSync(path.join(projectDir, 'src', 'routes', 'users.js'), USERS_SOURCE);
    const git = (...args: string[]) => execFileSync('git', args, { cwd: projectDir, stdio: 'pipe' }).toString().trim();
    git('init', '-q');
    git('-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'Start');
    git('add', '.');
    git('-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Add the users routes');
    const routesCommit = git('rev-parse', '--short=7', 'HEAD');
    // A later commit that does not touch the routes file: the row must still name the one that did.
    fs.writeFileSync(path.join(projectDir, 'README.md'), 'Shop API\n');
    git('add', 'README.md');
    git('-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false', 'commit', '-q', '-m', 'Add a readme');

    await createCollection(page, 'drift-shop', collectionsDir);
    await createRequest(page, 'list users', 'drift-shop', { url: 'http://localhost:3000/api/users' });
    await createRequest(page, 'one user', 'drift-shop', { url: 'http://localhost:3000/api/users/:id' });
    const contentsOf = (folder: string) =>
      Object.fromEntries(fs.readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => {
          const file = path.join(entry.parentPath, entry.name);
          return [path.relative(folder, file), fs.readFileSync(file, 'utf8')];
        }));
    const collectionDir = path.join(collectionsDir, 'drift-shop');
    const savedCollection = contentsOf(collectionDir);

    await electronApp.evaluate(({ dialog }, folder) => {
      (dialog as any).originalShowOpenDialog = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, projectDir);

    try {
      await test.step('Before a project is linked there is nothing to compare', async () => {
        await openCollectionSettings(page, 'drift-shop');
        await expect(locators.link()).toBeVisible();
        await expect(locators.driftToggle()).toHaveCount(0);
      });

      await test.step('Linking the project shows the renamed path parameter, with where the code declares the route', async () => {
        await locators.link().click();
        await expect(locators.driftToggle()).toHaveText('1 difference with the project\'s routes');
        await locators.driftToggle().click();
        await expect(locators.driftRow('param-renamed')).toContainText('one user · path parameter renamed: :id → :userId');
        await expect(locators.driftRow('param-renamed')).toContainText('src/routes/users.js:4');
        await expect(locators.driftRow('param-renamed').getByTestId('code-drift-commit')).toHaveText(new RegExp(`^last commit of the file: ${routesCommit}, \\d{4}-\\d{2}-\\d{2}$`));
        await expect(locators.driftRow('param-renamed').getByTestId('code-drift-commit')).toHaveAttribute('title', 'Add the users routes · Test');
      });

      await test.step('A method changed and a route added in the code show up without doing anything in the app', async () => {
        fs.writeFileSync(
          path.join(projectDir, 'src', 'routes', 'users.js'),
          USERS_SOURCE.replace(`router.get('/:userId', one);`, `router.patch('/:userId', one);\nrouter.post('/', create);`)
        );
        await expect(locators.driftToggle()).toHaveText('2 differences with the project\'s routes', { timeout: 20000 });
        await expect(locators.driftToggle()).toHaveAttribute('aria-expanded', 'true');
        await expect(locators.driftRow('method-changed')).toContainText('one user · the project now answers PATCH /api/users/:userId');
        await expect(locators.driftRow('new-route')).toContainText('POST /api/users · no request in the collection calls it');
        await expect(locators.driftRow('method-changed').getByTestId('code-drift-commit')).toContainText('changed since, not committed');
      });

      await test.step('The request opens from its row, and no file of the collection was changed', async () => {
        await locators.driftOpen('one user').click();
        await expect(common.tabs.activeRequestTab()).toContainText('one user');
        expect(contentsOf(collectionDir)).toEqual(savedCollection);
      });

      await test.step('The sidebar counts them from any tab, and leads to the list', async () => {
        const notice = page.getByTestId('module-drift-notice');
        await expect(notice).toHaveText('2 differences');
        await notice.click();
        await expect(locators.driftToggle()).toBeVisible();
      });

      await test.step('The proposed fix is shown as a diff, goes into the unsaved changes, and is written only on save', async () => {
        await openCollectionSettings(page, 'drift-shop');
        await locators.driftToggle().click();
        await expect(locators.driftFix('new-route')).toHaveCount(0);
        await locators.driftFix('method-changed').click();
        await expect(locators.driftFixModal()).toContainText('Fix for «one user»');
        await expect(locators.driftFixModal()).toContainText('PATCH');
        await locators.driftFixApply().click();
        await expect(locators.driftFixModal()).toHaveCount(0);
        await expect(common.tabs.activeRequestTab()).toContainText('one user');
        expect(contentsOf(collectionDir)).toEqual(savedCollection);

        await saveRequest(page);
        const saved = Object.entries(contentsOf(collectionDir)).find(([file]) => /one user/.test(file))?.[1] || '';
        expect(saved).toMatch(/patch/i);
        expect(saved).toContain('http://localhost:3000/api/users/:userId');
        await openCollectionSettings(page, 'drift-shop');
        await expect(locators.driftToggle()).toHaveText('1 difference with the project\'s routes', { timeout: 20000 });
      });
    } finally {
      await electronApp.evaluate(({ dialog }) => {
        dialog.showOpenDialog = (dialog as any).originalShowOpenDialog;
      });
      await closeAllCollections(page);
    }
  });

  test('a fix can be sent at once, and its answer is shown against the previous one', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(2 * 60 * 1000);
    const locators = buildCommonLocators(page).projectRoutes;
    const collectionsDir = await createTmpDir('code-drift-verify-collections');
    const projectDir = path.join(await createTmpDir('code-drift-verify-code'), 'shop-api');
    fs.mkdirSync(path.join(projectDir, 'src', 'routes'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ name: 'shop-api', dependencies: { express: '^4.18.0' } }));
    fs.writeFileSync(path.join(projectDir, 'src', 'app.js'), APP_SOURCE);
    fs.writeFileSync(path.join(projectDir, 'src', 'routes', 'users.js'), USERS_SOURCE.replace(`router.get('/:userId', one);`, `router.patch('/:userId', one);`));

    const received: string[] = [];
    const server = http.createServer((req, res) => {
      received.push(`${req.method} ${req.url}`);
      res.writeHead(req.method === 'PATCH' ? 200 : 404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ found: req.method === 'PATCH' }));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as net.AddressInfo;

    await electronApp.evaluate(({ dialog }, folder) => {
      (dialog as any).originalShowOpenDialog = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, projectDir);

    try {
      await createCollection(page, 'drift-verify', collectionsDir);
      await createRequest(page, 'one user', 'drift-verify', { url: `http://127.0.0.1:${port}/api/users/7` });
      await page.getByTestId('send-arrow-icon').click();
      await expect(page.getByTestId('response-status-code')).toContainText('404', { timeout: 30000 });

      await openCollectionSettings(page, 'drift-verify');
      await locators.link().click();
      await locators.driftToggle().click();
      await locators.driftFix('method-changed').click();
      expect(received).toEqual(['GET /api/users/7']);
      await locators.driftFixSend().click();

      await expect(page.getByTestId('response-compare-status')).toContainText('404', { timeout: 30000 });
      await expect(page.getByTestId('response-compare-status')).toContainText('200');
      expect(received).toEqual(['GET /api/users/7', 'PATCH /api/users/7']);
    } finally {
      server.close();
      await electronApp.evaluate(({ dialog }) => {
        dialog.showOpenDialog = (dialog as any).originalShowOpenDialog;
      });
      await closeAllCollections(page);
    }
  });

  test('what the description asks for and a request lacks is added to its unsaved changes', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(2 * 60 * 1000);
    const locators = buildCommonLocators(page).projectRoutes;
    const collectionsDir = await createTmpDir('drift-contract-collections');
    const projectDir = path.join(await createTmpDir('drift-contract-code'), 'shop-api');
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'openapi.json'), JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Shop', version: '1' },
      paths: {
        '/api/users': {
          get: {
            parameters: [
              { name: 'page', in: 'query', required: true, schema: { type: 'integer', example: 2 } },
              { name: 'X-Tenant', in: 'header', required: true, schema: { type: 'string', example: 'acme' } }
            ],
            responses: {}
          }
        }
      }
    }));

    await electronApp.evaluate(({ dialog }, folder) => {
      (dialog as any).originalShowOpenDialog = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, projectDir);

    try {
      await createCollection(page, 'drift-contract', collectionsDir);
      await createRequest(page, 'users', 'drift-contract', { url: 'http://localhost:3000/api/users' });
      await openCollectionSettings(page, 'drift-contract');
      await locators.link().click();
      await locators.driftToggle().click();
      await locators.driftFix('contract').click();
      await expect(locators.driftFixModal()).toContainText('Adds what the request lacks');
      await expect(locators.driftFixModal()).toContainText('acme');
      await locators.driftFixApply().click();

      await expect(page.locator('#request-url')).toContainText('http://localhost:3000/api/users?page=2');
      const contents = () => fs.readdirSync(path.join(collectionsDir, 'drift-contract')).filter((file) => /^users\./.test(file))
        .map((file) => fs.readFileSync(path.join(collectionsDir, 'drift-contract', file), 'utf8')).join('');
      expect(contents()).not.toContain('X-Tenant');

      await saveRequest(page);
      await expect.poll(contents).toContain('X-Tenant');
      expect(contents()).toContain('acme');
    } finally {
      await electronApp.evaluate(({ dialog }) => {
        dialog.showOpenDialog = (dialog as any).originalShowOpenDialog;
      });
      await closeAllCollections(page);
    }
  });

  test('the requests that are missing are created on the chosen server, and nothing is sent', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(2 * 60 * 1000);
    const common = buildCommonLocators(page);
    const locators = common.projectRoutes;
    const collectionsDir = await createTmpDir('create-missing-collections');
    const projectDir = path.join(await createTmpDir('create-missing-code'), 'shop-api');
    fs.mkdirSync(path.join(projectDir, 'src', 'routes'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'package.json'), JSON.stringify({ name: 'shop-api', dependencies: { express: '^4.18.0' } }));
    fs.writeFileSync(path.join(projectDir, 'src', 'app.js'), APP_SOURCE.replace('app.listen', `app.get('/health', health);\napp.listen`));
    fs.writeFileSync(path.join(projectDir, 'src', 'routes', 'users.js'), USERS_SOURCE);

    const received: string[] = [];
    const server = http.createServer((req, res) => {
      received.push(`${req.method} ${req.url}`);
      res.end('{}');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as net.AddressInfo;

    await electronApp.evaluate(({ dialog }, folder) => {
      (dialog as any).originalShowOpenDialog = dialog.showOpenDialog;
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
    }, projectDir);

    try {
      await createCollection(page, 'create-missing', collectionsDir);
      await openCollectionSettings(page, 'create-missing');
      await locators.link().click();
      await locators.createMissing().click();
      await expect(locators.createModal()).toContainText('GET');
      await locators.createRow('/health').getByTestId('create-requests-choice').click();
      await locators.createServer().fill(`http://127.0.0.1:${port}`);
      await expect(locators.createConfirm()).toHaveText('Create 2 requests');
      await page.screenshot({ path: test.info().outputPath('create-requests.png') });
      await locators.createConfirm().click();

      await expect(locators.driftToggle()).toHaveText('1 difference with the project\'s routes', { timeout: 20000 });
      const files = fs.readdirSync(path.join(collectionsDir, 'create-missing'), { recursive: true }).map(String);
      expect(files.filter((file) => /^users[\\/]GET /.test(file))).toHaveLength(2);
      const one = files.find((file) => /userId/.test(file)) || '';
      expect(fs.readFileSync(path.join(collectionsDir, 'create-missing', one), 'utf8')).toContain(`http://127.0.0.1:${port}/api/users/:userId`);
      expect(received).toEqual([]);
    } finally {
      server.close();
      await electronApp.evaluate(({ dialog }) => {
        dialog.showOpenDialog = (dialog as any).originalShowOpenDialog;
      });
      await closeAllCollections(page);
    }
  });
});
