import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { test, expect } from '../../../playwright';
import { buildSecurityProbeLocators, openRequest, openSecurityProbe, selectEnvironment, sendRequestAndWaitForResponse } from '../../utils/page';

type Received = { url: string; authorization?: string; cookie?: string };

// A local API that hands out any user to anyone, so both probes find something and nothing leaves the machine.
const startLeakyApi = async () => {
  const received: Received[] = [];
  const api = http.createServer((req, res) => {
    received.push({ url: req.url || '', authorization: req.headers.authorization, cookie: req.headers.cookie });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': 'session=anonymous; Path=/' });
    res.end(JSON.stringify({ id: (req.url || '').split('/').pop(), email: 'someone@example.com' }));
  });
  const port = await new Promise<number>((resolve) => api.listen(0, '127.0.0.1', () => resolve((api.address() as net.AddressInfo).port)));
  const stop = () => new Promise<void>((resolve) => {
    api.closeAllConnections();
    api.close(() => resolve());
  });
  return { port, received, stop };
};

test.describe('Test authorization', () => {
  test('finds an endpoint that answers without credentials and to another user, and saves the finding as a request', async ({ pageWithUserData: page, collectionFixturePath }) => {
    test.setTimeout(2 * 60 * 1000);
    const api = await startLeakyApi();
    const probe = buildSecurityProbeLocators(page);

    try {
      await test.step('Point both environments at the local API', async () => {
        await page.locator('[data-app-state="loaded"]').waitFor();
        for (const name of ['user-a', 'user-b']) {
          const file = path.join(collectionFixturePath!, 'environments', `${name}.yml`);
          fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('http://127.0.0.1:1', `http://127.0.0.1:${api.port}`));
        }
        await openRequest(page, 'probe-collection', 'get user');
        await selectEnvironment(page, 'user-a');
        await expect.poll(async () => {
          await page.getByTestId('send-arrow-icon').click();
          return api.received.length;
        }, { timeout: 20000 }).toBeGreaterThan(0);
        await sendRequestAndWaitForResponse(page, 200);
        expect(api.received.at(-1)).toMatchObject({ url: '/users/42', authorization: 'Bearer token-a' });
      });

      await test.step('Without credentials the server still answers with data', async () => {
        await openSecurityProbe(page);
        const before = api.received.length;
        await probe.send('no-auth').click();
        await expect(probe.result('no-auth')).toHaveAttribute('data-verdict', 'finding');
        await expect(probe.result('no-auth')).toContainText('without any credential');
        expect(api.received).toHaveLength(before + 1);
        expect(api.received.at(-1)).toEqual({ url: '/users/42', authorization: undefined, cookie: undefined });
      });

      await test.step('With user-b\'s credentials it hands over user-a\'s object', async () => {
        await expect(probe.environment()).toHaveValue(/.+/);
        await probe.send('other-environment').click();
        await expect(probe.result('other-environment')).toHaveAttribute('data-verdict', 'finding');
        await expect(probe.result('other-environment')).toContainText('credentials of user-b');
        expect(api.received.at(-1)).toMatchObject({ url: '/users/42', authorization: 'Bearer token-b', cookie: undefined });
      });

      await test.step('The finding is saved in Security with an assertion that fails until the server refuses it', async () => {
        await probe.save('no-auth').click();
        const saved = path.join(collectionFixturePath!, 'Security', 'get user (without credentials).yml');
        await expect.poll(() => fs.existsSync(saved), { timeout: 15000 }).toBe(true);
        const text = fs.readFileSync(saved, 'utf8');
        expect(text).toMatch(/operator: in\s+value: 401, 403/);
        // OpenCollection writes no auth key for «none»; anything else here would send the collection's token.
        expect(text).not.toMatch(/^\s*auth:/m);
        expect(text).not.toContain('token-a');
        await expect(page.getByTestId('sidebar-collection-item-row').filter({ hasText: 'get user (without credentials)' })).toBeVisible();
      });
    } finally {
      await api.stop();
    }
  });
});
