import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { test, expect } from '../../../playwright';
import {
  buildCommonLocators,
  closeSecurityProbe,
  openRequest,
  openSecurityProbe,
  selectEnvironment,
  sendRequest,
  sendSecurityProbe
} from '../../utils/page';

const COLLECTION = 'probe-collection';

type Received = { url: string; authorization?: string; cookie?: string };

// A local API that hands out any user to anyone and sets a cookie, to see on the wire what each probe sends.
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
  test('a probe sends no credential and no cookie, or only the other environment\'s, and leaves the session alone', async ({ pageWithUserData: page, collectionFixturePath }) => {
    test.setTimeout(2 * 60 * 1000);
    const api = await startLeakyApi();
    const { securityProbe: probe } = buildCommonLocators(page);

    try {
      await test.step('Point both environments at the local API and send once as user-a', async () => {
        for (const name of ['user-a', 'user-b']) {
          const file = path.join(collectionFixturePath!, 'environments', `${name}.yml`);
          fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('http://127.0.0.1:1', `http://127.0.0.1:${api.port}`));
        }
        await openRequest(page, COLLECTION, 'get user');
        await selectEnvironment(page, 'user-a');
        // The environment files are reloaded by the watcher; send until the new host is in use.
        await expect.poll(async () => {
          await sendRequest(page, undefined, 3000).catch(() => {});
          return api.received.length;
        }, { timeout: 20000 }).toBeGreaterThan(0);
        expect(api.received.at(-1)).toMatchObject({ url: '/users/42', authorization: 'Bearer token-a' });
      });

      await test.step('Without credentials: no auth header and no cookie, though the last answer set one', async () => {
        await openSecurityProbe(page);
        const before = api.received.length;
        await sendSecurityProbe(page, 'no-auth', 'finding');
        await expect(probe.result('no-auth')).toContainText('without any credential');
        expect(api.received).toHaveLength(before + 1);
        expect(api.received.at(-1)).toEqual({ url: '/users/42', authorization: undefined, cookie: undefined });
      });

      await test.step('As user-b: user-b\'s token on user-a\'s object, still without the cookie', async () => {
        await expect(probe.environment()).toHaveValue(/.+/);
        await sendSecurityProbe(page, 'other-environment', 'finding');
        await expect(probe.result('other-environment')).toContainText('credentials of user-b');
        expect(api.received.at(-1)).toMatchObject({ url: '/users/42', authorization: 'Bearer token-b', cookie: undefined });
        await closeSecurityProbe(page);
      });
    } finally {
      await api.stop();
    }
  });
});
