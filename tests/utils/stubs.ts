import { ElectronApplication } from '../../playwright';

/**
 * Stub the native open dialog (folders or files) so `showOpenDialog` resolves to `filePaths`.
 * Pass an empty array to simulate the user cancelling the dialog. The returned function puts the real
 * dialog back, for a spec that shares its app with others.
 */
export const stubOpenDirectoryDialog = async (app: ElectronApplication, filePaths: string[] = []) => {
  await app.evaluate(({ dialog }, paths: string[]) => {
    const stubbed = dialog as { showOpenDialog: typeof dialog.showOpenDialog; realShowOpenDialog?: typeof dialog.showOpenDialog };
    stubbed.realShowOpenDialog ??= dialog.showOpenDialog;
    stubbed.showOpenDialog = () => Promise.resolve({ canceled: paths.length === 0, filePaths: paths });
  }, filePaths);
  return () => app.evaluate(({ dialog }) => {
    const stubbed = dialog as { showOpenDialog: typeof dialog.showOpenDialog; realShowOpenDialog?: typeof dialog.showOpenDialog };
    if (stubbed.realShowOpenDialog) stubbed.showOpenDialog = stubbed.realShowOpenDialog;
    delete stubbed.realShowOpenDialog;
  });
};
