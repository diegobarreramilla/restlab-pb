import fs from 'fs';
import http from 'http';
import type { AddressInfo } from 'net';
import path from 'path';
import { test, expect } from '../../../playwright';
import { createCollection, createRequest, selectRequestPaneTab } from '../../utils/page';
import { expandApiSpecsSection, openApiSpecFromDialog, removeApiSpecFromWorkspace } from '../../utils/page/openapi/render-spec';

const COLLECTION_NAME = 'openapi-routes';
const SPEC_TITLE = 'Pets API';

const SPEC = `openapi: 3.0.0
info:
  title: ${SPEC_TITLE}
  version: 1.0.0
servers:
  - url: https://api.pets.test/v1
paths:
  /pets:
    get:
      summary: List pets
    post:
      summary: Create a pet
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                name:
                  type: string
                age:
                  type: integer
  /pets/{petId}:
    get:
      summary: Get a pet
      parameters:
        - name: petId
          in: path
          required: true
          schema:
            type: string
  /owners:
    get:
      summary: List owners
`;

test.describe('Route suggestions from an OpenAPI description', () => {
  test('typing a path in the URL bar suggests the routes, and choosing one completes the request', async ({ page, electronApp, createTmpDir }) => {
    test.setTimeout(2 * 60 * 1000);
    const dir = await createTmpDir('openapi-routes');
    const specPath = path.join(dir, 'pets.yaml');
    fs.writeFileSync(specPath, SPEC);

    const urlEditor = page.getByTestId('request-url').locator('.CodeMirror');
    const suggestions = page.getByTestId('route-suggestion');
    const typeAtEnd = async (text: string) => {
      await urlEditor.click();
      await page.keyboard.press('End');
      await page.keyboard.type(text);
    };

    await createCollection(page, COLLECTION_NAME, dir);
    await createRequest(page, 'new pet', COLLECTION_NAME, { url: 'http://localhost:3000' });

    await test.step('Without a description nothing is suggested', async () => {
      await typeAtEnd('/pe');
      await expect(urlEditor).toContainText('http://localhost:3000/pe');
      await expect(suggestions).toHaveCount(0);
    });

    try {
      await test.step('Open the description under API Specs', async () => {
        await expandApiSpecsSection(page);
        await openApiSpecFromDialog(page, electronApp, specPath);
        await expect(page.getByText(SPEC_TITLE).first()).toBeVisible();
        await page.locator('.collection-item-name').filter({ hasText: 'new pet' }).click();
        await expect(urlEditor).toContainText('http://localhost:3000/pe');
      });

      await test.step('Typing more of the path lists the routes that fit', async () => {
        await typeAtEnd('t');
        await expect(suggestions).toHaveCount(3);
        await expect(suggestions.filter({ hasText: 'Create a pet' })).toContainText('POST');
        await expect(suggestions.filter({ hasText: 'List owners' })).toHaveCount(0);
      });

      await test.step('Choosing one keeps the typed server and fills in the path, the method and the body', async () => {
        await suggestions.filter({ hasText: 'Create a pet' }).click();
        await expect(urlEditor).toContainText('http://localhost:3000/pets');
        await expect(page.getByTestId('request-url').locator('..')).toContainText('POST');

        await selectRequestPaneTab(page, 'Body');
        await expect(page.getByTestId('request-pane')).toContainText('"name"');
        await expect(page.getByTestId('request-pane')).toContainText('"age"');
      });

      await test.step('A route with a parameter creates the path parameter', async () => {
        await typeAtEnd('/');
        await suggestions.filter({ hasText: 'Get a pet' }).click();
        await expect(urlEditor).toContainText('http://localhost:3000/pets/:petId');

        await selectRequestPaneTab(page, 'Params');
        await expect(page.getByTestId('request-pane').locator('input[value="petId"]')).toBeVisible();
      });
    } finally {
      await removeApiSpecFromWorkspace(page, SPEC_TITLE);
    }
  });
});

const SERVER_DESCRIPTION = {
  openapi: '3.0.0',
  info: { title: 'Local shop', version: '1.0.0' },
  components: { securitySchemes: { token: { type: 'http', scheme: 'bearer' } } },
  security: [{ token: [] }],
  paths: {
    '/api/users': { get: { summary: 'List users' } },
    '/api/users/{userId}/invoices': {
      get: {
        summary: 'List the invoices of a user',
        parameters: [
          { name: 'userId', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'X-Tenant', in: 'header', required: true, schema: { type: 'string' } }
        ]
      }
    }
  }
};

test.describe('Route suggestions without a description at hand', () => {
  let server: http.Server;
  let origin: string;
  const asked: string[] = [];

  test.beforeAll(async () => {
    server = http.createServer((req, res) => {
      asked.push(req.url || '');
      if (req.url === '/openapi.json') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(SERVER_DESCRIPTION));
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  test.afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  test('suggests the paths the collection already uses, and the routes of the server once it is asked', async ({ page, createTmpDir }) => {
    test.setTimeout(2 * 60 * 1000);
    const dir = await createTmpDir('local-routes');
    const host = origin.replace('http://', '');

    const urlEditor = page.getByTestId('request-url').locator('.CodeMirror');
    const suggestions = page.getByTestId('route-suggestion');
    const lookup = page.getByTestId('route-lookup');
    const typeAtEnd = async (text: string) => {
      await urlEditor.click();
      await page.keyboard.press('End');
      await page.keyboard.type(text);
    };

    await createCollection(page, 'local-routes', dir);
    await createRequest(page, 'orders', 'local-routes', { url: `${origin}/orders/:orderId` });
    await createRequest(page, 'invoices', 'local-routes', { url: origin });

    await test.step('A path another request of the collection uses is offered, with the offer to ask the server', async () => {
      await typeAtEnd('/');
      await expect(suggestions).toHaveCount(1);
      await expect(suggestions).toContainText('/orders/:orderId');
      await expect(lookup).toHaveText(`Look for routes on ${host}`);
      expect(asked).toEqual([]);
    });

    await test.step('Asking the server brings its routes, and it is asked only once', async () => {
      await lookup.click();
      await expect(page.getByText(`Found 2 routes on ${host}`)).toBeVisible();
      await expect(suggestions.filter({ hasText: 'List users' })).toBeVisible();
      await expect(lookup).toHaveCount(0);
      expect(asked).toEqual(['/openapi.json']);
    });

    await test.step('A later segment is enough to find a route, and choosing it adds its header and authentication', async () => {
      await typeAtEnd('inv');
      await expect(suggestions).toHaveCount(1);
      await suggestions.filter({ hasText: 'List the invoices of a user' }).click();
      await expect(urlEditor).toContainText(`${origin}/api/users/:userId/invoices`);

      await selectRequestPaneTab(page, 'Headers');
      await expect(page.getByTestId('request-pane')).toContainText('X-Tenant');
      await selectRequestPaneTab(page, 'Auth');
      await expect(page.getByTestId('request-pane')).toContainText('Bearer Token');
    });
  });
});
