import fs from 'fs';
import path from 'path';
import { test, expect, closeElectronApp, Page } from '../../playwright';
import { waitForReadyPage } from '../utils/page';
import { buildCommonLocators } from '../utils/page/locators';
import { buildMockServerLocators, openCreateMockServerModal, openMockServerFromSidebar, startMockServer } from '../utils/page/mock-server';
import { buildApiSpecPanelLocators, openApiSpecFromDialog } from '../utils/page/openapi/render-spec';

const PREFERENCES = JSON.stringify({
  preferences: { onboarding: { hasLaunchedBefore: true, hasSeenWelcomeModal: true }, beta: { 'mock-server': false } }
});

const SERVER_NAME = 'Petstore Mock';

const SPEC = `openapi: 3.0.3
info:
  title: Petstore
  version: 1.0.0
servers:
  - url: https://api.petstore.test/v1
paths:
  /pets/{id}:
    get:
      summary: Get a pet
      responses:
        '200':
          $ref: '#/components/responses/Pet'
        '404':
          $ref: '#/components/responses/Missing'
  /pets:
    post:
      summary: Create a pet
      responses:
        default:
          description: Created
          content:
            application/json:
              example: { created: true }
components:
  responses:
    Pet:
      description: A pet
      content:
        application/json:
          example: { name: Rex }
    Missing:
      description: Not Found
      content:
        application/json:
          example: { code: missing }
`;

const createFromSpec = async (page: Page) => {
  const ms = buildMockServerLocators(page);
  await openCreateMockServerModal(page);
  await test.step('Create a mock server from the API spec', async () => {
    await ms.nameInput().fill(SERVER_NAME);
    await ms.sourceSpecRadio().check();
    await ms.specSelect().selectOption({ index: 1 });
    await ms.modalSubmit().click();
    await expect(ms.dashboard()).toBeVisible({ timeout: 10000 });
  });
};

const expectPetAnswer = async (port: string) => {
  const answer = await fetch(`http://127.0.0.1:${port}/v1/pets/5`);
  expect(answer.status).toBe(200);
  expect(await answer.json()).toEqual({ name: 'Rex' });
};

test.describe('Mock server from an OpenAPI description', () => {
  test('answers what the description says, and is still there after a restart', async ({ launchElectronApp, createTmpDir }) => {
    test.setTimeout(90000);
    const userDataPath = await createTmpDir('openapi-mock-server');
    // Profiles that ran a version where the feature was hidden saved it as off
    fs.writeFileSync(path.join(userDataPath, 'preferences.json'), PREFERENCES);
    const specPath = path.join(await createTmpDir('petstore'), 'petstore.yaml');
    fs.writeFileSync(specPath, SPEC);

    const app = await launchElectronApp({ userDataPath });
    try {
      const page = await waitForReadyPage(app);
      const ms = buildMockServerLocators(page);
      await openApiSpecFromDialog(page, app, specPath);
      await expect(buildApiSpecPanelLocators(page).sidebarItems()).toHaveCount(1, { timeout: 10000 });
      await createFromSpec(page);
      await expect(ms.tabRoutesCount()).toHaveText('2');
      const port = await startMockServer(page);

      await test.step('Its paths hang from the server of the description', async () => {
        await expectPetAnswer(port);
        const created = await fetch(`http://127.0.0.1:${port}/v1/pets`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"name":"Rex"}' });
        expect(await created.json()).toEqual({ created: true });
      });

      await test.step('A malformed body gets a clear JSON error', async () => {
        const answer = await fetch(`http://127.0.0.1:${port}/v1/pets`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"name":' });
        expect(answer.status).toBe(400);
        expect((await answer.json()).error).toContain('not valid JSON');
      });

      await test.step('The log shows each request once', async () => {
        await ms.tabLog().click();
        await expect(ms.logRows()).toHaveCount(3);
        await fetch(`http://127.0.0.1:${port}/v1/pets/6`, { method: 'HEAD' });
        await expect(ms.logRows()).toHaveCount(4);
        await expect(ms.logCount()).toHaveText('4 requests');
        await page.setViewportSize({ width: 1024, height: 700 });
        await page.screenshot({ path: test.info().outputPath('log.png') });
      });
    } finally {
      await closeElectronApp(app);
    }

    const reopened = await launchElectronApp({ userDataPath });
    try {
      const page = await waitForReadyPage(reopened);
      const ms = buildMockServerLocators(page);
      await openMockServerFromSidebar(page, SERVER_NAME);
      await expect(ms.statusText()).toHaveText('Stopped');
      await expect(ms.tabRoutesCount()).toHaveText('2');
      await expectPetAnswer(await startMockServer(page));
    } finally {
      await closeElectronApp(reopened);
    }
  });
});

test.describe('Mock server from a collection without examples', () => {
  const REQUEST = 'meta {\n  name: users\n  type: http\n  seq: 1\n}\n\nget {\n  url: https://api.test/{{version}}/users\n  body: none\n  auth: none\n}\n';

  test('says it answers with an empty JSON, and does', async ({ launchElectronApp, createTmpDir }) => {
    const userDataPath = await createTmpDir('no-examples-mock');
    const collectionPath = path.join(await createTmpDir('no-examples'), 'plain-api');
    fs.mkdirSync(collectionPath);
    fs.writeFileSync(path.join(collectionPath, 'bruno.json'), JSON.stringify({ version: '1', name: 'plain-api', type: 'collection' }));
    fs.writeFileSync(path.join(collectionPath, 'users.bru'), REQUEST);
    fs.writeFileSync(path.join(userDataPath, 'preferences.json'), JSON.stringify({ ...JSON.parse(PREFERENCES), lastOpenedCollections: [collectionPath] }));

    const app = await launchElectronApp({ userDataPath });
    try {
      const page = await waitForReadyPage(app);
      const ms = buildMockServerLocators(page);
      await expect(ms.collectionRow('plain-api')).toBeVisible();
      await openCreateMockServerModal(page);
      await ms.nameInput().fill('Plain Mock');
      await ms.collectionSelect().selectOption({ label: 'plain-api' });
      await expect(ms.modalSubmit()).toBeEnabled({ timeout: 10000 });
      await ms.modalSubmit().click();

      await expect(buildCommonLocators(page).toast.byMessage(/1 request had no saved example/)).toBeVisible();
      const port = await startMockServer(page);
      const answer = await fetch(`http://127.0.0.1:${port}/v2/users`);
      expect([answer.status, await answer.text()]).toEqual([200, '{}']);
    } finally {
      await closeElectronApp(app);
    }
  });
});
