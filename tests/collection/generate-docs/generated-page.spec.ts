import fs from 'fs';
import path from 'path';
import { test, expect } from '../../../playwright';
import { closeAllCollections, createCollection, createFolder, createRequest, generateCollectionDocs } from '../../utils/page';

const COLLECTION = 'Generated page';

test.describe('Generate Documentation - the page itself', () => {
  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('opens from the disk, asks nothing to any server, and sends a request only when told to', async ({ electronApp, page, createTmpDir }) => {
    await createCollection(page, COLLECTION, await createTmpDir('docs-page-collection'));
    await createRequest(page, 'Health', COLLECTION, { url: 'https://api.example.com/health' });
    await createFolder(page, 'Birds', COLLECTION);
    await createRequest(page, 'Parrot', 'Birds', { url: 'https://api.example.com/parrot', inFolder: true });

    const { content, fileName } = await generateCollectionDocs(page, COLLECTION);
    const file = path.join(await createTmpDir('docs-page'), fileName);
    fs.writeFileSync(file, content);
    expect(content.length).toBeLessThan(400_000);

    // A window of its own stands in for the reader's browser: it shares nothing with the app's
    const opened = electronApp.waitForEvent('window');
    await electronApp.evaluate(({ BrowserWindow }) => {
      new BrowserWindow({ width: 1300, height: 900, webPreferences: { partition: 'docs-reader' } }).loadURL('about:blank');
    });
    const reader = await opened;
    try {
      const asked: string[] = [];
      reader.on('request', (request) => request.url().startsWith('http') && asked.push(request.url()));

      await test.step('The page opens with the order of the sidebar', async () => {
        await reader.goto(`file://${file}`);
        await expect(reader.getByRole('heading', { level: 1 })).toHaveText(COLLECTION);
        await expect(reader.locator('.sidebar .page-link-name')).toHaveText([/Overview|Resumen/, 'Birds', 'Health']);
      });

      await test.step('Search finds a request inside a folder', async () => {
        await reader.getByTestId('docs-search-button').click();
        await reader.getByTestId('docs-search').locator('input').fill('parrot');
        await reader.getByTestId('docs-search').locator('input').press('Enter');
        await expect(reader.getByRole('heading', { level: 1 })).toHaveText('Parrot');
        await expect(reader.getByTestId('docs-code')).toContainText('curl \'https://api.example.com/parrot\'');
        expect(asked).toEqual([]);
      });

      await test.step('Nothing leaves until the reader presses Send', async () => {
        await reader.route(/^https?:/, (route) => route.fulfill({ json: { ok: true }, headers: { 'Access-Control-Allow-Origin': '*' } }));
        await reader.getByTestId('docs-send').click();
        await expect(reader.getByTestId('docs-answer')).toContainText('"ok": true');
        expect(asked).toEqual(['https://api.example.com/parrot']);
      });
    } finally {
      await reader.close();
    }
  });
});
