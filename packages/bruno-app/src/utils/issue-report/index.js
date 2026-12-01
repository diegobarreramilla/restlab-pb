import toast from 'react-hot-toast';
import i18n from 'src/i18n';
import { ISSUES_URL } from 'utils/branding';

// GitHub refuses /issues/new links much longer than this, so a longer report travels through the
// clipboard instead of the URL.
const MAX_ISSUE_URL_LENGTH = 8000;

export const buildNewIssueUrl = ({ title, body, labels }) => {
  const params = new URLSearchParams({ title });
  if (body) params.set('body', body);
  if (labels) params.set('labels', labels);
  return `${ISSUES_URL}/new?${params.toString()}`;
};

export const isIssueUrlTooLong = (report) => buildNewIssueUrl(report).length > MAX_ISSUE_URL_LENGTH;

/**
 * Opens a new issue with the report filled in. When the report does not fit in the URL, the body is
 * copied to the clipboard and the issue opens with the title only, so nothing in the report is lost.
 */
export const openIssueReport = async ({ title, body, labels }) => {
  if (!isIssueUrlTooLong({ title, body, labels })) {
    window.open(buildNewIssueUrl({ title, body, labels }), '_blank');
    return;
  }

  try {
    await navigator.clipboard.writeText(body);
    toast.success(i18n.t('ISSUE_REPORT.DETAILS_COPIED'), { duration: 5000 });
  } catch (err) {
    toast.error(i18n.t('ISSUE_REPORT.COPY_FAILED'), { duration: 3000 });
  }
  window.open(buildNewIssueUrl({ title, labels }), '_blank');
};
