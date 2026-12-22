import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import useCopyToClipboard from 'hooks/useCopyToClipboard';
import StyledWrapper from './StyledWrapper';

/**
 * One way to add RestLab's MCP server to an agent: shows `shownText` (the token masked) and copies `text`
 * (the token whole).
 */
const AgentServerCommand = ({ label, text, shownText, testId }) => {
  const { t } = useTranslation();
  const { copied, copyToClipboard } = useCopyToClipboard();
  const copy = () => copyToClipboard(text).catch(() => toast.error(t('AGENT_SERVER.COPY_FAILED')));
  return (
    <StyledWrapper>
      <div className="command-header">
        <span className="command-label">{label}</span>
        <button type="button" className="command-copy" onClick={copy} data-testid={`${testId}-copy`}>
          {copied ? t('AGENT_SERVER.COPIED') : t('AGENT_SERVER.COPY')}
        </button>
      </div>
      <pre className="command-code" data-testid={testId}>{shownText}</pre>
    </StyledWrapper>
  );
};

export default AgentServerCommand;
