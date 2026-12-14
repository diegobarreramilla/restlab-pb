import React from 'react';
import classnames from 'classnames';
import statusCodePhraseMap from './get-status-code-phrase';
import StyledWrapper from './StyledWrapper';

// Success reads as success, client and server errors as errors; redirects stay neutral.
const statusClassName = (status) => classnames({
  'text-ok': status >= 100 && status < 300,
  'text-error': status >= 400 && status < 600
});

const StatusCode = ({ status, statusText, isStreaming }) => {
  return (
    <StyledWrapper className={`response-status-code ${statusClassName(status)}`} data-testid="response-status-code">
      {status} {statusText || statusCodePhraseMap[status]} {isStreaming ? ' - STREAMING' : null}
    </StyledWrapper>
  );
};
export default StatusCode;
