import { useMemo, useState } from 'react';
import { compareResponses, listComparableSends } from 'utils/response-compare';
import ResponseDifferences from '../ResponseDifferences';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const describeSend = (send, isLatest, t) => {
  const time = new Date(send.timestamp).toLocaleTimeString();
  return `${time} · ${send.response.status}${isLatest ? ` · ${t('COMPARE.LATEST')}` : ''}`;
};

const SendPicker = ({ label, sends, value, onChange, testId }) => {
  const { t } = useTranslation();
  return (
    <label className="flex items-center gap-2">
      {label}
      <select value={value} onChange={(event) => onChange(Number(event.target.value))} data-testid={testId}>
        {sends.map((send, index) => (
          <option key={send.timestamp} value={send.timestamp}>{describeSend(send, index === 0, t)}</option>
        ))}
      </select>
    </label>
  );
};

// Shows what changed between two answers of this request, taken from the sends the Timeline keeps.
const ResponseCompare = ({ collection, item }) => {
  const { t } = useTranslation();
  const sends = useMemo(() => listComparableSends(collection.timeline, item.uid), [collection.timeline, item.uid]);
  const [picked, setPicked] = useState({});

  const after = sends.find((send) => send.timestamp === picked.after) || sends[0];
  const before = sends.find((send) => send.timestamp === picked.before) || sends.find((send) => send !== after);

  const comparison = useMemo(
    () => (before && after ? compareResponses(before.response, after.response) : null),
    [before, after]
  );

  if (!comparison) {
    return (
      <StyledWrapper data-testid="response-compare">
        <div className="compare-empty">{t('COMPARE.EMPTY')}</div>
      </StyledWrapper>
    );
  }

  return (
    <StyledWrapper data-testid="response-compare">
      <div className="compare-pickers">
        <SendPicker label={t('COMPARE.COMPARE')} sends={sends} value={after.timestamp} onChange={(timestamp) => setPicked({ ...picked, after: timestamp })} testId="response-compare-after" />
        <SendPicker label={t('COMPARE.WITH')} sends={sends} value={before.timestamp} onChange={(timestamp) => setPicked({ ...picked, before: timestamp })} testId="response-compare-before" />
      </div>

      <ResponseDifferences comparison={comparison} />
    </StyledWrapper>
  );
};

export default ResponseCompare;
