import { useTranslation } from 'react-i18next';
import useDiagnosis from 'hooks/useDiagnosis';
import { summaryOf } from 'utils/diagnosis';
import CodePlace from './CodePlace';
import ServerStep from './ServerStep';
import StyledWrapper from './StyledWrapper';

/**
 * One request from end to end: what was sent, what it answered, and the code of the server that answered. What to look at
 * first goes on top.
 */
const Diagnosis = ({ item, collection }) => {
  const { t } = useTranslation();
  const { port, trace } = useDiagnosis({ item, collection });
  const { response, requestSent } = item;
  const end = trace?.end || null;
  const summary = summaryOf({ status: response.status, end, isSeen: Boolean(trace?.isDone && !trace.error) });

  return (
    <StyledWrapper data-testid="diagnosis">
      {summary && (
        <div className="summary" data-testid="diagnosis-summary">
          {t(`DIAGNOSIS.${summary.text}`, { status: summary.status })}
          {summary.place && <>{' '}<CodePlace place={summary.place} collection={collection} withCode /></>}
        </div>
      )}
      <ol className="steps">
        <li className="step" data-testid="diagnosis-request">
          <h3>{t('DIAGNOSIS.REQUEST')}</h3>
          <p className="request-line">{[requestSent?.method, requestSent?.url].filter(Boolean).join(' ')} · {typeof response.status === 'number' ? response.status : t('DIAGNOSIS.NO_ANSWER')}</p>
        </li>
        <ServerStep item={item} collection={collection} port={port} trace={trace} isEndTold={Boolean(summary?.place)} />
      </ol>
    </StyledWrapper>
  );
};

export default Diagnosis;
