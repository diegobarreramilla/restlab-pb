import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { IconAlertCircle, IconBrandGithub, IconCopy, IconDeviceFloppy, IconX } from '@tabler/icons';
import StyledWrapper from './StyledWrapper';
import { ISSUES_URL } from 'utils/branding';
import { isIssueUrlTooLong, openIssueReport } from 'utils/issue-report';
import { buildImportReportFileName, buildImportReportText, formatImportedCount, getImportReportSourceLabel, summarizeImportIssues } from 'utils/importers/import-report';
import { useTranslation } from 'react-i18next';

const ImportIssuesToastContent = ({ toastInstance, issues, summary, report }) => {
  const { t } = useTranslation();
  const [includeItems, setIncludeItems] = useState(false);
  const hasSourceItems = issues.some((i) => i.sourceItem);
  // Written for the user, as a recording's are: they say what to do next, and there is nothing to report to anyone
  const areNotices = issues.every((issue) => issue.code);
  const sourceLabel = report?.format ? getImportReportSourceLabel(report.format) : t('COMMON.COLLECTION');

  const issuesSummary = issues.map((i) => `[${i.severity.toUpperCase()}] ${i.path} — ${i.message}`).join('\n');

  const buildIssueBody = () => {
    const sections = [
      '### Description',
      `${sourceLabel} import completed with issues. Some items could not be converted.`,
      '',
      '### Import Issues',
      '```',
      issuesSummary,
      '```'
    ];

    if (includeItems) {
      const itemsWithSource = issues.filter((i) => i.sourceItem);
      if (itemsWithSource.length > 0) {
        const itemsJson = itemsWithSource
          .map((i) => `// ${i.path}\n${JSON.stringify(i.sourceItem, null, 2)}`)
          .join('\n\n');
        sections.push(
          '',
          '### Failed Items',
          '> **Please redact any sensitive information (API keys, tokens, passwords, internal URLs) before submitting.**',
          '```json',
          itemsJson,
          '```'
        );
      }
    }

    sections.push(
      '',
      '### Steps to Reproduce',
      '1. Import the attached Postman collection (redact sensitive data before attaching)',
      '2. ',
      '',
      '### Additional Context',
      ''
    );

    return sections.join('\n');
  };

  const isUrlTooLong = useMemo(() => {
    return Boolean(ISSUES_URL) && isIssueUrlTooLong({ title: t('APP.IMPORT', { sourceLabel, summary }), body: buildIssueBody(), labels: 'bug' });
  }, [issues, summary, includeItems]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(issuesSummary);
      toast.success(t('APP.COPIED_TO_CLIPBOARD'), { duration: 2000 });
    } catch (err) {
      toast.error(t('COMMON.FAILED_TO_COPY_TO_CLIPBOARD'), { duration: 3000 });
    }
  };

  const handleSaveReport = async () => {
    try {
      const result = await window.ipcRenderer.invoke('renderer:save-import-report', {
        defaultFileName: buildImportReportFileName(report.collectionName),
        content: buildImportReportText({
          collectionName: report.collectionName,
          format: report.format,
          report,
          issues
        })
      });
      if (result?.saved) {
        toast.success(t('IMPORT_REPORT.SAVED'), { duration: 2000 });
      }
    } catch (err) {
      toast.error(t('IMPORT_REPORT.SAVE_FAILED'), { duration: 3000 });
    }
  };

  const handleReport = () => openIssueReport({ title: t('APP.IMPORT', { sourceLabel, summary }), body: buildIssueBody(), labels: 'bug' });

  return (
    <StyledWrapper
      data-testid="import-issues-toast"
      style={{
        opacity: toastInstance.visible ? 1 : 0,
        transform: toastInstance.visible ? 'translateX(0)' : 'translateX(100%)'
      }}
    >
      <div className={`toast-accent ${areNotices ? 'is-notice' : ''}`} />
      <div className="toast-body">
        <button
          type="button"
          className="toast-close"
          aria-label={t('APP.CLOSE_TOAST')}
          data-testid="import-issues-toast-close"
          onClick={() => toast.dismiss(toastInstance.id)}
        >
          <IconX size={14} />
        </button>
        <div className="toast-title" data-testid="import-issues-toast-title">
          {report ? `${formatImportedCount(report)}: ${summary}` : t('APP.IMPORTED_WITH_ISSUES', { summary })}
        </div>
        {areNotices ? (
          <ul className="toast-notices" data-testid="import-issues-notices">
            {issues.map((issue, index) => <li key={index}>{issue.message}</li>)}
          </ul>
        ) : (
          <div className="toast-hint">{t('APP.OPEN_DEVTOOLS_CONSOLE_TO_SEE_WHICH')}</div>
        )}
        {hasSourceItems && (
          <label className="toast-checkbox">
            <input
              type="checkbox"
              checked={includeItems}
              onChange={(e) => setIncludeItems(e.target.checked)}
              data-testid="import-issues-include-items-checkbox"
            />
            <div className="toast-checkbox-text">
              <span className="toast-checkbox-label">{t('APP.INCLUDE_FAILED_REQUEST_DATA')}</span>
              <span className="toast-checkbox-desc">{t('APP.ATTACHES_THE_RAW_POSTMAN_REQUEST_ITEMS')}</span>
            </div>
          </label>
        )}
        {isUrlTooLong && (
          <div className="toast-warning" data-testid="import-issues-url-too-long-warning">
            <IconAlertCircle size={14} className="toast-warning-icon" />
            <span>{t('APP.ISSUE_DETAILS_ARE_TOO_LONG_TO')}</span>
          </div>
        )}
        <div className="toast-actions">
          {ISSUES_URL && !areNotices && (
            <button className="toast-btn" onClick={handleReport} data-testid="import-issues-report-btn">
              <IconBrandGithub size={13} />
              {t('APP.REPORT_ISSUE')}
            </button>
          )}
          <button className="toast-btn" onClick={handleCopy} data-testid="import-issues-copy-btn">
            <IconCopy size={13} />
            {t('APP.COPY_ISSUES')}
          </button>
          {report && (
            <button className="toast-btn" onClick={handleSaveReport} data-testid="import-issues-save-report-btn">
              <IconDeviceFloppy size={13} />
              {t('IMPORT_REPORT.SAVE')}
            </button>
          )}
        </div>
      </div>
    </StyledWrapper>
  );
};

/**
 * Show an import issues toast in the bottom-right corner.
 * Aggregates all issues into a single toast — does not stack.
 */
let activeImportToastId = null;

export const showImportIssuesToast = (issues, report = null) => {
  if (activeImportToastId) {
    toast.dismiss(activeImportToastId);
  }

  const summary = summarizeImportIssues(issues);

  activeImportToastId = toast.custom(
    (toastInstance) => (
      <ImportIssuesToastContent toastInstance={toastInstance} issues={issues} summary={summary} report={report} />
    ),
    { duration: Infinity, position: 'bottom-right' }
  );

  return activeImportToastId;
};

export default ImportIssuesToastContent;
