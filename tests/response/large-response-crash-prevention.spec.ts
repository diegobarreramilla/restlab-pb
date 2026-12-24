import http from 'http';
import net from 'net';
import { test, expect } from '../../playwright';
import { closeAllCollections, createCollection, createRequest } from '../utils/page/actions';

const ITEM_COUNT = 160000;

// A local API that answers with about 11 MB of JSON, so the test needs no network.
const startApi = async () => {
  const body = JSON.stringify(Array.from({ length: ITEM_COUNT }, (_, id) => ({ id, name: `item ${id}`, text: `lorem ipsum dolor sit amet ${id}` })));
  const api = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(body);
  });
  await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', () => resolve()));
  const stop = () => new Promise<void>((resolve) => {
    api.closeAllConnections();
    api.close(() => resolve());
  });
  return { port: (api.address() as net.AddressInfo).port, stop };
};

test.describe('Large responses', () => {
  test('a response over 10 MB shows its start at once, and the whole of it when asked', async ({ page, createTmpDir }) => {
    test.setTimeout(90 * 1000);
    const api = await startApi();
    const editor = page.getByTestId('response-preview-container').locator('.CodeMirror');
    const bar = page.getByTestId('large-response-bar');
    const textOfEditor = () => editor.evaluate((element: any) => element.CodeMirror.getValue() as string);

    try {
      await createCollection(page, 'large', await createTmpDir('large'));
      await createRequest(page, 'report', 'large', { url: `http://127.0.0.1:${api.port}/report` });

      await test.step('The first part is readable without any step in between', async () => {
        await page.getByTestId('send-arrow-icon').click();
        await expect(bar).toContainText('Showing the first 1MB of', { timeout: 30000 });
        await expect(editor).toContainText('"name": "item 0"');
        expect(await textOfEditor()).not.toContain(`"item ${ITEM_COUNT - 1}"`);
      });

      await test.step('The whole response is one click away', async () => {
        await page.getByTestId('large-response-show-all').click();
        await expect(bar).toHaveCount(0);
        await expect.poll(async () => (await textOfEditor()).includes(`"item ${ITEM_COUNT - 1}"`), { timeout: 30000 }).toBe(true);
      });
    } finally {
      await api.stop();
      await closeAllCollections(page);
    }
  });
});
