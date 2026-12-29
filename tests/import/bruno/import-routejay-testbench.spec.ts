import { test } from '../../../playwright';
import * as path from 'path';
import { closeAllCollections, importCollection } from '../../utils/page';

test.describe('Import Routejay Testbench Collection', () => {
  test.afterAll(async ({ page }) => {
    await closeAllCollections(page);
  });

  test('Import Routejay Testbench collection successfully', async ({ page, createTmpDir }) => {
    const routejayFile = path.resolve(__dirname, 'fixtures', 'routejay-testbench.json');

    await importCollection(page, routejayFile, await createTmpDir('routejay-testbench-test'), {
      expectedCollectionName: 'routejay-testbench'
    });
  });
});
