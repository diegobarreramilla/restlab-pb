import { Page } from '../../../playwright';

/** The collection Overview's link between a collection and the project whose code declares its routes. */
export const buildProjectRoutesLocators = (page: Page) => ({
  link: () => page.getByTestId('project-routes-link'),
  summary: () => page.getByTestId('project-routes-summary'),
  details: () => page.getByTestId('project-routes-details'),
  toggle: () => page.getByTestId('project-routes-toggle'),
  /** The description the project's server publishes, read when the user confirms its address. */
  serverOpen: () => page.getByTestId('project-routes-server-open'),
  serverAddress: () => page.getByTestId('project-routes-server-address'),
  serverRead: () => page.getByTestId('project-routes-server-read'),
  serverSource: () => page.getByTestId('project-routes-server-source'),
  serverForget: () => page.getByTestId('project-routes-server-forget'),
  /** What was found in the chosen folder, to confirm before linking it: its backends and the container of one. */
  connectModal: () => page.getByTestId('connect-project-modal'),
  connectPart: (folder: string) => page.getByTestId('connect-project-part').filter({ hasText: `${folder}/` }),
  connectContainer: () => page.getByTestId('connect-project-container'),
  connectConfirm: () => page.getByTestId('connect-project-modal-submit-btn'),
  /** The environment proposed when nothing defines the address of the project's server. */
  prepareEnvironment: () => page.getByTestId('prepare-environment'),
  environmentModal: () => page.getByTestId('prepare-environment-modal'),
  environmentServer: () => page.getByTestId('prepare-environment-server'),
  environmentVariable: (name: string) => page.getByTestId('prepare-environment-variable').getByLabel(name, { exact: true }),
  environmentCreate: () => page.getByTestId('prepare-environment-modal-submit-btn'),
  /** Where the requests of the collection and the routes of the project disagree. */
  driftToggle: () => page.getByTestId('code-drift-toggle'),
  driftRow: (kind: string) => page.locator(`[data-testid="code-drift-row"][data-kind="${kind}"]`),
  driftOpen: (requestName: string) => page.getByTestId('code-drift-open').filter({ hasText: requestName }),
  /** The fix proposed for a difference: a diff of the request, applied to its unsaved changes. */
  driftFix: (kind: string) => page.locator(`[data-testid="code-drift-row"][data-kind="${kind}"]`).getByTestId('code-drift-fix'),
  driftFixModal: () => page.getByTestId('code-drift-fix-modal'),
  driftFixApply: () => page.getByTestId('code-drift-fix-modal-submit-btn'),
  driftFixSend: () => page.getByTestId('code-drift-fix-send'),
  /** Creating the requests that would call the routes nobody calls yet. */
  createMissing: () => page.getByTestId('code-drift-create'),
  createModal: () => page.getByTestId('create-requests-modal'),
  createServer: () => page.getByTestId('create-requests-server'),
  createRow: (path: string) => page.getByTestId('create-requests-row').filter({ hasText: path }),
  createConfirm: () => page.getByTestId('create-requests-modal-submit-btn')
});
