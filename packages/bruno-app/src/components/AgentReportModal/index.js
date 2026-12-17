import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Modal from 'components/Modal';
import HiddenValueText from 'components/HiddenValueText';
import Button from 'ui/Button';
import { callIpc } from 'utils/common/ipc';
import StyledWrapper from './StyledWrapper';

/**
 * The package for the user's agent, exactly as it will be copied or saved, with what was hidden marked.
 * It opens over the whole window, so it stays when the place it was opened from goes away (a failure card
 * closed by a new send) and is not read out as part of that place.
 */
const AgentReportModal = ({ report, requestName, onClose }) => {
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
      const { saved } = await callIpc('renderer:agent-report:save', { text: report.text, requestName });
      if (saved) {
        toast.success(t('AGENT_REPORT.SAVED'));
        onClose();
      }
    } catch (error) {
      toast.error(t('AGENT_REPORT.SAVE_FAILED'));
    }
  };

  // The dialog copies on Enter from anywhere but a submit button; on this button Enter means save.
  const keepEnterForSave = (event) => {
    if (event.key === 'Enter') event.stopPropagation();
  };

  return createPortal(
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
        <Button type="button" color="secondary" variant="outline" onClick={save} onKeyDown={keepEnterForSave} data-testid="agent-report-save">
          {t('AGENT_REPORT.SAVE')}
        </Button>
      )}
    >
      <StyledWrapper>
        <p className="report-hint">{t('AGENT_REPORT.HINT')}</p>
        <p className="report-hidden-count" data-testid="agent-report-hidden">
          {report.hidden > 0 ? t('AGENT_REPORT.HIDDEN', { count: report.hidden }) : t('AGENT_REPORT.HIDDEN_NONE')}
        </p>
        <pre className="report-text" data-testid="agent-report-text"><HiddenValueText text={report.text} /></pre>
      </StyledWrapper>
    </Modal>,
    document.body
  );
};

export default AgentReportModal;
