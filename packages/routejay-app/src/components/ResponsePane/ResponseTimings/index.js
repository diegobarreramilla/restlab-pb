import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { responseTimings } from 'utils/response-timings';
import StyledWrapper from './StyledWrapper';

const PHASE_LABEL_KEYS = {
  dns: 'RESPONSE_TIMINGS.DNS',
  connect: 'RESPONSE_TIMINGS.CONNECT',
  tls: 'RESPONSE_TIMINGS.TLS',
  wait: 'RESPONSE_TIMINGS.WAIT',
  download: 'RESPONSE_TIMINGS.DOWNLOAD'
};

// Where the time of the last request went, from the phases the network layer marked.
const ResponseTimings = ({ timeline }) => {
  const { t } = useTranslation();
  const timings = useMemo(() => responseTimings(timeline), [timeline]);
  if (!timings) return null;

  const phases = timings.segments.map(({ key, ms }) => ({ key, ms, label: t(PHASE_LABEL_KEYS[key]) }));
  const total = timings.total || 1;

  return (
    <StyledWrapper data-testid="response-timings">
      <div className="timing-bar" role="img" aria-label={phases.map(({ label, ms }) => `${label} ${ms} ms`).join(', ')}>
        {phases.map(({ key, ms }) => (
          <span key={key} className={`timing-segment ${key}`} style={{ flexGrow: Math.max(ms, total / 100) }} />
        ))}
      </div>
      <div className="timing-labels" aria-hidden="true">
        {phases.map(({ key, ms, label }) => (
          <span key={key} className={`timing-label ${key}`} data-testid={`response-timing-${key}`}>{`${label} ${ms}`}</span>
        ))}
      </div>
    </StyledWrapper>
  );
};

export default ResponseTimings;
