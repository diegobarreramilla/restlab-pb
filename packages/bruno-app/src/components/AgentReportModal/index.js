import { Fragment } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Modal from 'components/Modal';
import Button from 'ui/Button';
import { callIpc } from 'utils/common/ipc';
import { agentReportFileName } from 'utils/agent-report';
import StyledWrapper from './StyledWrapper';

const HIDDEN_VALUE = /(<redacted>)/;

// Hidden values are drawn as marks so the user can see where something was held back.
const MarkedText = ({ text }) => text.split(HIDDEN_VALUE).map((part, index) => (
  index % 2 === 1 ? <mark key={index} className="report-hidden">{part}</mark> : <Fragment key={index}>{part}</Fragment>
));

/** The package for the user's agent, exactly as it will be copied or saved, with what was hidden marked. */
const AgentReportModal = ({ report, item, onClose }) => {
  const { t } = useTranslation();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report.text);
      toast.success(t('AGENT_REPORT.COPIED'));
      onClose();
    } catch (error) {
      toast.error(t('AGENT_REPORT.COPY_FAILED'));
    }
  };

  const save = async () => {
    try {
      const { saved } = await callIpc('renderer:agent-report:save', { text: report.text, fileName: agentReportFileName(item) });
      if (saved) {
        toast.success(t('AGENT_REPORT.SAVED'));
        onClose();
      }
    } catch (error) {
      toast.error(t('AGENT_REPORT.SAVE_FAILED'));
    }
  };

  return (
    <Modal
      size="lg"
      title={t('AGENT_REPORT.TITLE')}
      confirmText={t('AGENT_REPORT.COPY')}
      cancelText={t('AGENT_REPORT.CLOSE')}
      handleConfirm={copy}
      handleCancel={onClose}
      onClose={onClose}
      dataTestId="agent-report"
      footerLeft={(
        <Button type="button" color="secondary" variant="outline" onClick={save} data-testid="agent-report-save">
          {t('AGENT_REPORT.SAVE')}
        </Button>
      )}
    >
      <StyledWrapper>
        <p className="report-hint">{t('AGENT_REPORT.HINT')}</p>
        <p className="report-hidden-count" data-testid="agent-report-hidden">
          {report.hidden > 0 ? t('AGENT_REPORT.HIDDEN', { count: report.hidden }) : t('AGENT_REPORT.HIDDEN_NONE')}
        </p>
        <pre className="report-text" data-testid="agent-report-text"><MarkedText text={report.text} /></pre>
      </StyledWrapper>
    </Modal>
  );
};

export default AgentReportModal;
