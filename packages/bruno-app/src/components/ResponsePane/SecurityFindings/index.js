import { IconShieldLock, IconX } from '@tabler/icons';
import { useTranslation } from 'react-i18next';
import ActionIcon from 'ui/ActionIcon';
import StyledWrapper from './StyledWrapper';

const FINDING_LABELS = {
  'stack-trace': 'SECURITY_FINDINGS.STACK_TRACE',
  'internal-path': 'SECURITY_FINDINGS.INTERNAL_PATH',
  'sql-error': 'SECURITY_FINDINGS.SQL_ERROR',
  'secret-in-response': 'SECURITY_FINDINGS.SECRET_IN_RESPONSE',
  'server-version': 'SECURITY_FINDINGS.SERVER_VERSION',
  'cors-credentials-wildcard': 'SECURITY_FINDINGS.CORS_CREDENTIALS_WILDCARD'
};

// What a response leaks about its server, from `findPassiveSecurityFindings`. It names each kind of leak and
// never the leaked value. Closing it hides it until the next send.
const SecurityFindings = ({ findings, onDismiss }) => {
  const { t } = useTranslation();

  if (!findings.length) return null;

  return (
    <StyledWrapper role="status" data-testid="security-findings">
      <IconShieldLock size={16} strokeWidth={1.5} className="findings-icon" />
      <div className="findings-body">
        <strong>{t('SECURITY_FINDINGS.TITLE')}</strong>
        <ul>
          {findings.map((finding) => (
            <li key={finding.kind} data-kind={finding.kind}>{t(FINDING_LABELS[finding.kind])}</li>
          ))}
        </ul>
      </div>
      <ActionIcon size="xs" className="close-button" data-testid="security-findings-close" onClick={onDismiss} aria-label={t('SECURITY_FINDINGS.DISMISS')}>
        <IconX size={16} strokeWidth={1.5} />
      </ActionIcon>
    </StyledWrapper>
  );
};

export default SecurityFindings;
