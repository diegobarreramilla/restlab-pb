import { ElectronApplication } from '../../playwright';

/** The labels of the application menu's top-level entries (Collection, Edit, View…), as the main process built them. */
export const applicationMenuLabels = (app: ElectronApplication) => app.evaluate(({ Menu }) => (
  (Menu.getApplicationMenu()?.items ?? []).map((item) => item.label)
));
