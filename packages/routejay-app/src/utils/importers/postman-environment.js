import { RoutejayError } from 'utils/common/error';
import { postmanToRoutejayEnvironment } from '@routejay/converters';
import { coerceEnvName, dedupeImportedSecrets } from '@routejay/common/utils';
import i18n from 'src/i18n';

const importEnvironment = async (parsedFiles) => {
  try {
    const valid = [];
    const invalid = [];

    for (const parsedFile of parsedFiles) {
      try {
        const environment = postmanToRoutejayEnvironment(parsedFile.content);
        const name = coerceEnvName(environment.name);
        if (name === null) {
          throw new RoutejayError(i18n.t('ERRORS.INVALID_ENVIRONMENT_MISSING_OR_INVALID_NAME'));
        }
        valid.push({ ...environment, name, variables: dedupeImportedSecrets(environment.variables), filePath: parsedFile.filePath, fileName: parsedFile.fileName });
      } catch (err) {
        console.error(`Error processing file: ${parsedFile.fileName}`, err);
        invalid.push({ fileName: parsedFile.fileName, error: err.message });
      }
    }

    return { valid, invalid };
  } catch (err) {
    console.log(err);
    throw err instanceof RoutejayError ? err : new RoutejayError(i18n.t('ERRORS.IMPORT_ENVIRONMENT_FAILED'));
  }
};

export default importEnvironment;
