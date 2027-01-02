import http from 'http';
import type { AddressInfo } from 'net';
import { test, expect, Page } from '../../playwright';
import { closeAllCollections, createCollection, createRequest, sendRequestAndWaitForResponse, setWindowContentSize } from '../utils/page';
import { buildCommonLocators } from '../utils/page/locators';

const COLLECTION = 'response-header-layout';
const WINDOW_WIDTHS = [1400, 1120, 1000, 900];
/** Narrower than this, the size and then the time give up their place to the status and the actions. */
const WHOLE_FROM = 1120;
/** The narrowest window that the app allows. */
const NARROWEST = 700;

/** What the header shows cut, covered or missing; an empty list means that everything can be read. */
const headerProblems = (page: Page, whole: boolean) => page.getByTestId('response-pane-status').evaluate((status, whole) => {
  const problems: string[] = [];
  const header = status.closest('[role="tablist"]')!.getBoundingClientRect();
  const [code, time, size] = Array.from(status.children);
  const actions = status.parentElement!.querySelector('.response-pane-actions')!;
  const textOf = (element: Element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect();
  };

  const pieces = [
    { name: 'status', box: code.getBoundingClientRect() },
    { name: 'time', box: textOf(time) },
    { name: 'size', box: textOf(size) },
    { name: 'actions', box: textOf(actions) }
  ].map(({ name, box }) => ({ name, left: box.left, right: box.right, top: box.top }));
  const shown = pieces.filter((piece) => piece.top < status.getBoundingClientRect().bottom);
  if (whole && shown.length < pieces.length) problems.push('something is not shown');
  shown.forEach((piece, index) => {
    const next = shown[index + 1];
    if (next && piece.right > next.left + 0.5) problems.push(`${piece.name} runs into ${next.name}`);
    if (piece.left < header.left - 0.5 || piece.right > header.right + 0.5) problems.push(`${piece.name} is cut`);
  });
  if (code.clientWidth < 24) problems.push('the status code cannot be read');
  return problems;
}, whole);

test.describe('Response header', () => {
  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('the actions menu never covers the status, the time or the size', async ({ page, electronApp, createTmpDir }) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal Server Error', path: '/orders' }));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const original = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));

    try {
      await test.step('Send a request that fails', async () => {
        await createCollection(page, COLLECTION, await createTmpDir(COLLECTION));
        await createRequest(page, 'fails', COLLECTION, { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/orders` });
        await sendRequestAndWaitForResponse(page, 500);
      });

      for (const width of WINDOW_WIDTHS) {
        await test.step(`Everything can be read in a window ${width} wide`, async () => {
          await setWindowContentSize(electronApp, page, { width, height: 800 });
          await expect(buildCommonLocators(page).response.status()).toBeVisible();
          await expect.poll(() => headerProblems(page, width >= WHOLE_FROM)).toEqual([]);
        });
      }

      await test.step('The actions menu still opens in the narrowest window', async () => {
        await setWindowContentSize(electronApp, page, { width: NARROWEST, height: 800 });
        await page.getByTestId('response-actions-menu').click({ timeout: 5000 });
        await expect(page.getByRole('menu')).toBeVisible();
        await page.keyboard.press('Escape');
      });
    } finally {
      await setWindowContentSize(electronApp, page, original);
      server.close();
    }
  });
});
