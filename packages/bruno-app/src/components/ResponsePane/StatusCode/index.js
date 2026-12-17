import React from 'react';
import { statusSignal } from 'utils/response-status';
import statusCodePhraseMap from './get-status-code-phrase';
import StyledWrapper from './StyledWrapper';

const SIGNAL_CLASS_NAMES = { ok: 'text-ok', error: 'text-error' };

const StatusCode = ({ status, statusText, isStreaming }) => {
  return (
    <StyledWrapper className={`response-status-code ${SIGNAL_CLASS_NAMES[statusSignal(status)] || ''}`} data-testid="response-status-code">
      {status} {statusText || statusCodePhraseMap[status]} {isStreaming ? ' - STREAMING' : null}
    </StyledWrapper>
  );
};
export default StatusCode;
