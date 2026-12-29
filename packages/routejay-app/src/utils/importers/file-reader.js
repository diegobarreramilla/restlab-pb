import jsyaml from 'js-yaml';
import { RoutejayError } from 'utils/common/error';
import i18n from 'src/i18n';

export const fileParseError = () => i18n.t('ERRORS.FAILED_TO_PARSE_THE_FILE_ENSURE_IT_IS');

/**
 * Parse a File object as JSON or YAML and return the parsed object.
 * Throws with a user-friendly message on parse failure.
 */
export const parseFileAsJsonOrYaml = async (file) => {
  try {
    const text = await file.text();
    let parsed;
    if (file.name.toLowerCase().endsWith('.json')) {
      parsed = JSON.parse(text);
    } else {
      parsed = jsyaml.load(text);
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error(i18n.t('ERRORS.DOCUMENT_ROOT_MUST_BE_AN_OBJECT'));
    }
    return parsed;
  } catch {
    throw new Error(fileParseError());
  }
};

export const parseFileText = (text, file) => {
  // Handle WSDL files - return as plain text
  if (file.name.endsWith('.wsdl') || file.type === 'text/xml' || file.type === 'application/xml') {
    return text;
  }

  try {
    if (file.type === 'application/json' || /\.(json|har)$/i.test(file.name)) {
      return JSON.parse(text.replace(/^\uFEFF/, ''));
    }

    const parsed = jsyaml.load(text, { schema: jsyaml.JSON_SCHEMA });
    if (typeof parsed !== 'object' || parsed === null) {
      throw new Error();
    }
    return parsed;
  } catch {
    throw new Error(fileParseError());
  }
};

const readFile = (file) => {
  return new Promise((resolve, reject) => {
    const fileReader = new FileReader();
    fileReader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (parsed === null || typeof parsed !== 'object') {
          reject(new RoutejayError(i18n.t('ERRORS.UNABLE_TO_PARSE_JSON')));
          return;
        }
        resolve({ fileName: file.name, filePath: file.path || file.webkitRelativePath || '', content: parsed });
      } catch (err) {
        reject(new RoutejayError(i18n.t('ERRORS.UNABLE_TO_PARSE_JSON')));
      }
    };
    fileReader.onerror = () => reject(new RoutejayError(i18n.t('ERRORS.UNABLE_TO_READ_FILE')));
    fileReader.readAsText(file);
  });
};

export const readMultipleFiles = async (files) => {
  if (!files || files.length === 0) {
    throw new RoutejayError(i18n.t('ERRORS.NO_FILES_SELECTED'));
  }

  const parsedFiles = [];
  const invalidFiles = [];

  for (const file of files) {
    if (!file.name.toLowerCase().endsWith('.json')) {
      invalidFiles.push({ fileName: file.name, error: i18n.t('MESSAGES.ONLY_JSON') });
      continue;
    }

    try {
      const parsedFile = await readFile(file);
      parsedFiles.push(parsedFile);
    } catch (err) {
      invalidFiles.push({ fileName: file.name, error: err.message });
    }
  }

  return { parsedFiles, invalidFiles };
};
