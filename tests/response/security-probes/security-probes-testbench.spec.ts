import fs from 'fs';
import path from 'path';
import { test, expect } from '../../../playwright';
import {
  buildCommonLocators,
  closeSecurityProbe,
  openFolderRequest,
  openSecurityProbe,
  selectEnvironment,
  selectResponsePaneTabViaOverflow,
  sendRequest,
  sendSecurityProbe
} from '../../utils/page';

const COLLECTION = 'probe-collection';

// Its own file, so it gets its own app and its own copy of the collection: the app is cached per spec file.
test.describe('Test authorization against the test bench', () => {
  // Roadmap 16.2, «done when»: against the test bench, the broken routes give their finding, the correct one gives
  // none, and a saved finding fails until the server is fixed.
  test('finds the three flaws of the test bench and none on its correct route, and a saved finding fails until the server is fixed', async ({ pageWithUserData: page, collectionFixturePath }) => {
    test.setTimeout(3 * 60 * 1000);
    const { securityProbe: probe, sidebar, response } = buildCommonLocators(page);

    await test.step('The correct route refuses both probes and offers nothing to save', async () => {
      await openFolderRequest(page, COLLECTION, 'api', 'api user');
      await selectEnvironment(page, 'user-a');
      await sendRequest(page, 200);
      await openSecurityProbe(page);
      await sendSecurityProbe(page, 'no-auth', 'refused');
      await sendSecurityProbe(page, 'other-environment', 'refused');
      await expect(probe.result('other-environment')).toContainText('403');
      await expect(probe.save('no-auth')).toHaveCount(0);
      await expect(probe.save('other-environment')).toHaveCount(0);
      await closeSecurityProbe(page);
    });

    await test.step('Broken object-level authorization: refused without a token, found with another user\'s', async () => {
      await openFolderRequest(page, COLLECTION, 'api', 'api user-bola');
      await sendRequest(page, 200);
      await openSecurityProbe(page);
      await sendSecurityProbe(page, 'no-auth', 'refused');
      await sendSecurityProbe(page, 'other-environment', 'finding');
      await closeSecurityProbe(page);
    });

    await test.step('No authentication: found, and saved in Security', async () => {
      await openFolderRequest(page, COLLECTION, 'api', 'api user-open');
      await sendRequest(page, 200);
      await openSecurityProbe(page);
      await sendSecurityProbe(page, 'no-auth', 'finding');
      await probe.save('no-auth').click();
      await expect(sidebar.itemRow('api user-open (without credentials)')).toBeVisible();
      await closeSecurityProbe(page);
    });

    const savedFile = path.join(collectionFixturePath!, 'Security', 'api user-open (without credentials).yml');

    await test.step('The saved request keeps no credential and fails while the route stays open', async () => {
      await expect.poll(() => fs.existsSync(savedFile), { timeout: 15000 }).toBe(true);
      const text = fs.readFileSync(savedFile, 'utf8');
      expect(text).toMatch(/operator: in\s+value: 401, 403/);
      // OpenCollection writes no auth key for «none»; anything else here would send the collection's token.
      expect(text).not.toMatch(/^\s*auth:/m);
      expect(text).not.toContain('token-a');

      await sidebar.itemRow('api user-open (without credentials)').click();
      await sendRequest(page, 200);
      await selectResponsePaneTabViaOverflow(page, 'Tests');
      await expect(response.testSummary('assertions')).toContainText('Passed: 0, Failed: 1');
    });

    await test.step('Pointed at the fixed route, the same request passes', async () => {
      fs.writeFileSync(savedFile, fs.readFileSync(savedFile, 'utf8').replace('/open/users/', '/users/'));
      await expect.poll(async () => {
        await sendRequest(page, undefined, 3000).catch(() => {});
        return response.testSummary('assertions').textContent().catch(() => '');
      }, { timeout: 20000 }).toContain('Passed: 1, Failed: 0');
    });

    await test.step('A stack trace in an answer shows in the leaks card, with nothing sent', async () => {
      await openFolderRequest(page, COLLECTION, 'api', 'api crash');
      await sendRequest(page, 500);
      await expect(probe.leaks()).toBeVisible();
      await expect(probe.leaks()).toContainText('stack trace');
    });
  });
});
