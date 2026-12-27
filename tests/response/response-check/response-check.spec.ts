import http from 'http';
import net from 'net';
import { test, expect } from '../../../playwright';
import { createCollection, createRequest, selectResponsePaneTab, sendRequest } from '../../utils/page';
import { buildResponseCheckLocators, openResponseCheck } from '../../utils/page/response-check';

const COLLECTION_NAME = 'response-check';

// Each answer has another date and another number of visits; `lost` takes a field away.
const startServer = async () => {
  const state = { calls: 0, lost: false };
  const server = http.createServer((_req, res) => {
    state.calls += 1;
    const user = { id: 7, name: 'Ada', visits: state.calls, seenAt: new Date().toISOString(), roles: [{ key: 'admin' }], accessToken: 'very-secret' };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(state.lost ? { ...user, name: undefined } : user));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, state, url: `http://127.0.0.1:${(server.address() as net.AddressInfo).port}/user` };
};

test('«This is right» writes a test that keeps passing, and fails when a field disappears', async ({ page, createTmpDir }) => {
  test.setTimeout(90 * 1000);
  const { server, state, url } = await startServer();
  const check = buildResponseCheckLocators(page);
  const results = page.getByTestId('response-pane');

  try {
    await createCollection(page, COLLECTION_NAME, await createTmpDir('response-check'));
    await createRequest(page, 'user', COLLECTION_NAME, { url });
    await sendRequest(page, 200);

    await test.step('The dialog sends the request again and shows what it will write', async () => {
      await openResponseCheck(page);
      await expect(check.status()).toContainText('was sent again');
      expect(state.calls).toBe(2);
      await expect(check.code()).toContainText('name: { const: "Ada" }');
      await expect(check.code()).toContainText('visits: { type: "number" }');
      await expect(check.code()).not.toContainText('very-secret');
      await expect(check.loose()).toContainText('seenAt');
      await page.screenshot({ path: test.info().outputPath('dialog.png') });
    });

    await test.step('The answer on screen is still the first one', async () => {
      await check.submit().click();
      await expect(check.code()).toHaveCount(0);
      await expect(results).toContainText('"visits": 1');
    });

    await test.step('The test passes twice in a row', async () => {
      await selectResponsePaneTab(page, 'Tests');
      for (const calls of [3, 4]) {
        await sendRequest(page, 200);
        await expect.poll(() => state.calls).toBe(calls);
        await expect(results).toContainText('Passed: 1, Failed: 0');
      }
    });

    await test.step('It fails when the server drops a field', async () => {
      state.lost = true;
      await sendRequest(page, 200);
      await expect(results).toContainText('Passed: 0, Failed: 1');
      await expect(results).toContainText('name');
    });
  } finally {
    server.close();
  }
});
