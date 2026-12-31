import * as path from 'path';
import AdmZip from 'adm-zip';
import { test, expect } from '../../../playwright';
import { importCollection } from '../../utils/page';

test('a zip import that fails says why and leaves the dialog open', async ({ page, createTmpDir }) => {
  const dir = await createTmpDir('zip-import-error');
  const zipFilePath = path.join(dir, 'Orders.zip');
  const zip = new AdmZip();
  zip.addFile('Orders/opencollection.yml', Buffer.from('opencollection: 1.0.0\ninfo:\n  name: Orders\n'));
  zip.writeZip(zipFilePath);

  await importCollection(page, zipFilePath, path.join(dir, 'missing-folder'));

  await expect(page.getByText(/location does not exist/i)).toBeVisible();

  // The dialog stays open, to choose again or leave
  const locationModal = page.getByTestId('import-collection-location-modal');
  await expect(locationModal).toBeVisible();
  await locationModal.getByRole('button', { name: 'Cancel' }).click();
  await expect(locationModal).toBeHidden();
});
