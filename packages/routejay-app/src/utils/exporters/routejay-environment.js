import { buildEnvVariable } from 'utils/environments';
import i18n from 'src/i18n';

export const exportRoutejayEnvironment = async ({ environments, environmentType, filePath, exportFormat = 'folder' }) => {
  try {
    const { ipcRenderer } = window;

    let cleanEnvironments = environments.map((environment) => ({
      name: environment.name,
      variables: (environment.variables || []).map((envVariable) => buildEnvVariable({ envVariable })),
      color: environment.color ?? undefined,
      extends: environment.extends ?? undefined
    }));

    await ipcRenderer.invoke('renderer:export-environment', {
      environments: cleanEnvironments,
      environmentType,
      format: 'json',
      filePath,
      exportFormat
    });
  } catch (error) {
    console.error(`Error exporting ${environmentType} environment as .json:`, error);
    throw new Error(i18n.t('ERRORS.FAILED_TO_EXPORT_ENVIRONMENTS', { environmentType }));
  }
};
