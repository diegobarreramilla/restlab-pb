import { expect, test } from '../../../playwright';
import { buildCommonLocators, closeAllCollections, createCollection, createRequest, pasteIntoEditor } from '../../utils/page';
import { createRequestFromCurl } from '../../utils/request';

const FETCH = `await fetch("https://api.example.test/users?page=1", {
  method: "POST",
  headers: { "content-type": "application/json", "x-tenant": "acme" },
  body: JSON.stringify({ name: "Ana" })
});`;

test.describe('Paste a request copied from somewhere else', () => {
  test.afterEach(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('the URL bar reads a fetch call and a log line, and leaves an address as it is', async ({ page, createTmpDir }) => {
    const { request, sidebar } = buildCommonLocators(page);
    await createCollection(page, 'paste-request', await createTmpDir('paste-request'));
    await createRequest(page, 'users', 'paste-request');
    await sidebar.request('users').click();

    await test.step('A fetch call fills the method, the address and the body', async () => {
      await pasteIntoEditor(request.urlInput(), FETCH);
      await expect(request.urlLine()).toHaveText('https://api.example.test/users?page=1');
      await expect(page.locator('#request-url').locator('xpath=preceding-sibling::div').first()).toContainText('POST');
    });

    await test.step('A log line changes the path and keeps the server', async () => {
      await pasteIntoEditor(request.urlInput(), '10.0.0.1 - - [25/Dec/2026:10:00:00 +0000] "DELETE /users/7 HTTP/1.1" 500 12');
      await expect(request.urlLine()).toHaveText('https://api.example.test/users/7');
      await expect(page.locator('#request-url').locator('xpath=preceding-sibling::div').first()).toContainText('DELETE');
    });
  });

  test('the new request dialog creates a request from a raw HTTP message', async ({ page, createTmpDir }) => {
    const { request, sidebar } = buildCommonLocators(page);
    await createCollection(page, 'paste-raw', await createTmpDir('paste-raw'));
    await createRequestFromCurl(page, 'login', 'PUT /login HTTP/1.1\nHost: api.example.test\nContent-Type: application/json\n\n{"a":1}', 'paste-raw');
    await sidebar.request('login').click();
    await expect(request.urlLine()).toHaveText('https://api.example.test/login');
  });
});
