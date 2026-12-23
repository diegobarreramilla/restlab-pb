import React from 'react';
import { statusSignal } from 'utils/response-status';
import statusCodePhraseMap from './get-status-code-phrase';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const SIGNAL_CLASS_NAMES = { ok: 'text-ok', error: 'text-error' };

const StatusCode = ({ status, statusText, isStreaming }) => {
  const { t } = useTranslation();
  return (
    <StyledWrapper className={`response-status-code ${SIGNAL_CLASS_NAMES[statusSignal(status)] || ''}`} data-testid="response-status-code">
      {status} {statusText || statusCodePhraseMap[status]} {isStreaming ? t('RESPONSE_PANE.STREAMING') : null}
    </StyledWrapper>
  );
};
export default StatusCode;
