import { ThemeImportError } from 'themes/import';

// The main process reports theme failures with a code (an invoke error reads "Error invoking remote method
// '…': Error: CODE"); the interface says them in the user's language. Errors without a code come from the
// renderer's import engine, which already speaks it.
const FILE_ERROR_KEYS = {
  THEME_TOO_LARGE: 'THEME_IMPORT.TOO_LARGE',
  NOT_AN_OMARCHY_THEME: 'THEME_IMPORT.NOT_AN_OMARCHY_THEME'
};

const CATALOG_ERROR_KEYS = {
  STRICT_NETWORK: 'THEMES.CATALOG_STRICT',
  CATALOG_TOO_LARGE: 'THEMES.CATALOG_TOO_LARGE',
  CATALOG_UNSUPPORTED: 'THEMES.CATALOG_UNSUPPORTED',
  ...FILE_ERROR_KEYS
};

const codeIn = (error, keys) => Object.keys(keys).find((code) => String(error?.message).includes(code));

/** Why a theme file could not be imported, for `THEMES.IMPORT_FAILED`. */
export const importFailureReason = (t, error) => {
  const code = codeIn(error, FILE_ERROR_KEYS);
  return code ? t(FILE_ERROR_KEYS[code]) : String(error?.message);
};

/** What to tell the user when the catalog or one of its themes could not be loaded. */
export const catalogFailureMessage = (t, error) => {
  if (error instanceof ThemeImportError) return t('THEMES.IMPORT_FAILED', { reason: error.message });
  const code = codeIn(error, CATALOG_ERROR_KEYS);
  return t(code ? CATALOG_ERROR_KEYS[code] : 'THEMES.CATALOG_UNAVAILABLE');
};
