import { harToRoutejayWithReport } from '@routejay/converters';
import { RoutejayError } from 'utils/common/error';
import i18n from 'src/i18n';

export { getHarCollectionName, isHar } from '@routejay/converters';

/** The collection of a browser recording, with what was left out said in the user's language. */
export const convertHarToRoutejayWithReport = (data) => {
  let result;
  try {
    result = harToRoutejayWithReport(data);
  } catch (err) {
    console.error('Error converting HAR:', err);
    throw new RoutejayError(i18n.t('IMPORT_REPORT.HAR_NOTHING_TO_IMPORT'));
  }
  return { ...result, issues: result.issues.map((issue) => ({ ...issue, message: i18n.t(`IMPORT_REPORT.${issue.code}`, issue.values) })) };
};
