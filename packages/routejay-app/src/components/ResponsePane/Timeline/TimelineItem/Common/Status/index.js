import React from 'react';
import { useTheme } from 'providers/Theme';
import { rgba } from 'polished';
import { statusSignal } from 'utils/response-status';

const Status = ({ statusCode }) => {
  const { theme } = useTheme();
  const isStringCode = typeof statusCode === 'string' && statusCode.length > 0;

  const color = { ok: theme.requestTabPanel.responseOk, error: theme.requestTabPanel.responseError }[statusSignal(statusCode)]
    || theme.colors.text.muted;

  const isStatusKnown = (typeof statusCode === 'number' && statusCode > 0) || isStringCode;
  const background = isStatusKnown ? rgba(color, 0.12) : 'transparent';

  return (
    <span
      className="timeline-status"
      data-testid="timeline-status"
      style={{
        color,
        background,
        fontWeight: 600,
        fontSize: 11,
        padding: '2px 8px',
        borderRadius: 3,
        letterSpacing: '0.02em',
        whiteSpace: 'nowrap'
      }}
    >
      {statusCode}
    </span>
  );
};

export default Status;
