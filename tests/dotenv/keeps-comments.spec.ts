import * as fs from 'fs';
import * as path from 'path';
import { test, expect } from '../../playwright';
import { closeAllCollections, createCollection, createEnvironment } from '../utils/page';

const ENV_FILE = `# Credentials of the test server
export HOST="https://example.test" # used by every request

USER_NAME='ana'
`;

test('saving a .env file from the table keeps its comments and formatting', async ({ page, createTmpDir }) => {
  const location = await createTmpDir('dotenv-comments');
  await createCollection(page, 'dotenv-comments', location);
  await createEnvironment(page, 'Test Env', 'collection');

  const collectionFolder = fs.readdirSync(location, { withFileTypes: true }).find((entry) => entry.isDirectory())?.name;
  const envPath = path.join(location, collectionFolder ?? '', '.env');
  fs.writeFileSync(envPath, ENV_FILE);

  await page.getByTestId('environment-selector-trigger').click();
  const section = page.locator('.section-header').filter({ hasText: '.env Files' });
  await section.click();
  await expect(section.locator('.section-badge')).toHaveText('1');
  await page.locator('.environment-item').filter({ hasText: '.env' }).click();

  const row = page.getByTestId('dotenv-var-row-USER_NAME');
  await row.locator('.CodeMirror').first().click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('eva');
  await page.getByTestId('save-dotenv').click();

  await expect.poll(() => fs.readFileSync(envPath, 'utf8')).toContain('eva');
  expect(fs.readFileSync(envPath, 'utf8')).toBe(ENV_FILE.replace('ana', 'eva'));
  await closeAllCollections(page);
});
