// Every section of this language, one file each (SECTION_NAME lives in section-name.json).
// The i18n spec fails if a file here is missing from this list or appears in only one language.

import common from './common.json';
import welcome from './welcome.json';
import support from './support.json';
import preferences from './preferences.json';
import privacy from './privacy.json';
import migrationBackups from './migration-backups.json';
import strictNetwork from './strict-network.json';
import offline from './offline.json';
import environments from './environments.json';
import git from './git.json';
import collectionCheck from './collection-check.json';
import failure from './failure.json';
import securityProbes from './security-probes.json';
import securityFindings from './security-findings.json';
import compare from './compare.json';
import codeDrift from './code-drift.json';
import projectRoutes from './project-routes.json';
import aiPreview from './ai-preview.json';
import secretsCheck from './secrets-check.json';
import migration from './migration.json';
import issueReport from './issue-report.json';
import importReport from './import-report.json';
import routes from './routes.json';
import drafts from './drafts.json';
import modules from './modules.json';
import commands from './commands.json';
import palette from './palette.json';
import themes from './themes.json';
import appearance from './appearance.json';
import responseTimings from './response-timings.json';
import themeImport from './theme-import.json';
import serverLogs from './server-logs.json';
import agentConnect from './agent-connect.json';
import agentReport from './agent-report.json';
import agentServer from './agent-server.json';
import titleBar from './title-bar.json';
import statusBar from './status-bar.json';
import sidebarFooter from './sidebar-footer.json';

export default {
  ...common,
  ...welcome,
  ...support,
  ...preferences,
  ...privacy,
  ...migrationBackups,
  ...strictNetwork,
  ...offline,
  ...environments,
  ...git,
  ...collectionCheck,
  ...failure,
  ...securityProbes,
  ...securityFindings,
  ...compare,
  ...codeDrift,
  ...projectRoutes,
  ...aiPreview,
  ...secretsCheck,
  ...migration,
  ...issueReport,
  ...importReport,
  ...routes,
  ...drafts,
  ...modules,
  ...commands,
  ...palette,
  ...themes,
  ...appearance,
  ...responseTimings,
  ...themeImport,
  ...serverLogs,
  ...agentConnect,
  ...agentReport,
  ...agentServer,
  ...titleBar,
  ...statusBar,
  ...sidebarFooter
};
