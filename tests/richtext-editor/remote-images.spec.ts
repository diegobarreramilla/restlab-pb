import http from 'http';
import { AddressInfo } from 'net';
import { test, expect } from '../../playwright';
import { closeAllCollections } from '../utils/page/actions';
import { setupRequestDocs, setMarkdownSource } from './actions';

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test.describe('Images of other servers in the documentation', () => {
  const visits: string[] = [];
  let server: http.Server;
  let base: string;

  test.beforeAll(async () => {
    server = http.createServer((request, response) => {
      visits.push(request.url || '');
      if (request.url === '/moved.png') {
        response.writeHead(302, { Location: '/target.png' }).end();
        return;
      }
      response.writeHead(200, { 'Content-Type': 'image/png' }).end(PIXEL);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  test.afterAll(() => server.close());

  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('are loaded only when the user asks for them', async ({ page, createTmpDir }) => {
    const locators = await setupRequestDocs(page, createTmpDir, 'test-richtext-remote-images');
    const bar = page.getByTestId('held-images');
    const images = locators.docs.proseMirror().locator('img[src^="http"]');
    const widths = () => images.evaluateAll((all) => all.map((image) => (image as HTMLImageElement).naturalWidth));

    await setMarkdownSource(locators, [`![one](${base}/one.png)`, '', `<div><img src="${base}/moved.png"></div>`, ''].join('\n'));
    await locators.docs.modeSwitchDocs().click();

    await test.step('Nothing is asked to the server, and a line says what is missing', async () => {
      await expect(bar).toContainText('2 images or videos from other servers have not been loaded.');
      expect(visits).toEqual([]);
    });

    await test.step('Load brings them, following a redirect', async () => {
      await page.getByTestId('held-images-load').click();
      await expect.poll(widths).toEqual([1, 1]);
      await expect(bar).toHaveCount(0);
      expect([...visits].sort()).toEqual(['/moved.png', '/one.png', '/target.png']);
    });

    await test.step('An image added later is held back again', async () => {
      await setMarkdownSource(locators, `![other](${base}/other.png)\n`);
      await locators.docs.modeSwitchDocs().click();
      await expect(bar).toContainText('1 image or video from another server has not been loaded.');
      expect(visits).not.toContain('/other.png');
    });
  });
});
