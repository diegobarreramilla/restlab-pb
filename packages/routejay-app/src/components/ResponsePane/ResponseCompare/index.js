import { useMemo, useState } from 'react';
import { compareResponses, listComparableSends } from 'utils/response-compare';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const SIGNS = { added: '+', removed: '-', same: ' ' };
const HEADER_CHANGE_LABELS = { added: 'COMPARE.HEADER_ADDED', removed: 'COMPARE.HEADER_REMOVED', changed: 'COMPARE.HEADER_CHANGED' };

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

const BodyComparison = ({ body }) => {
  const { t } = useTranslation();
  if (!body.comparable) {
    const what = body.reason === 'binary' ? t('COMPARE.BODY_NOT_TEXT') : t('COMPARE.BODY_TOO_LONG');
    return <div className="compare-note" data-testid="response-compare-body-note">{what}; {body.identical ? t('COMPARE.BODY_SAME_SUFFIX') : t('COMPARE.BODY_DIFFERS_SUFFIX')}</div>;
  }
  if (body.identical) {
    return <div className="compare-note" data-testid="response-compare-body-note">{t('COMPARE.BODY_SAME')}</div>;
  }
  return (
    <pre className="compare-body" data-testid="response-compare-body">
      {body.rows.map((row, index) =>
        row.kind === 'gap' ? (
          <div key={index} className="body-line gap">{t('COMPARE.UNCHANGED_LINES', { count: row.count })}</div>
        ) : (
          <div key={index} className={`body-line ${row.kind}`}>{SIGNS[row.kind]} {row.text}</div>
        )
      )}
    </pre>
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

  const { status, headers, body } = comparison;

  return (
    <StyledWrapper data-testid="response-compare">
      <div className="compare-pickers">
        <SendPicker label={t('COMPARE.COMPARE')} sends={sends} value={after.timestamp} onChange={(timestamp) => setPicked({ ...picked, after: timestamp })} testId="response-compare-after" />
        <SendPicker label={t('COMPARE.WITH')} sends={sends} value={before.timestamp} onChange={(timestamp) => setPicked({ ...picked, before: timestamp })} testId="response-compare-before" />
      </div>

      {comparison.identical ? (
        <div className="compare-note" data-testid="response-compare-identical">{t('COMPARE.IDENTICAL')}</div>
      ) : (
        <>
          <div data-testid="response-compare-status">
            <div className="compare-section-title">{t('COMPARE.STATUS')}</div>
            {status.changed ? (
              <><span className="status-before">{status.before}</span>{status.after}</>
            ) : (
              <span className="compare-note">{t('COMPARE.STATUS_SAME', { status: status.after })}</span>
            )}
          </div>

          <div data-testid="response-compare-headers">
            <div className="compare-section-title">{t('COMPARE.HEADERS')}</div>
            {headers.length === 0 ? (
              <span className="compare-note">{t('COMPARE.SAME')}</span>
            ) : (
              headers.map((header) => (
                <div key={header.name} className="header-row" data-testid="response-compare-header">
                  <span className="header-change">{t(HEADER_CHANGE_LABELS[header.change])}</span>
                  <span>
                    <span className="header-name">{header.name}</span>{': '}
                    {header.before !== undefined ? <span className="header-before">{header.before}</span> : null}
                    {header.before !== undefined && header.after !== undefined ? ' ' : null}
                    {header.after}
                  </span>
                </div>
              ))
            )}
          </div>

          <div>
            <div className="compare-section-title">
              {t('COMPARE.BODY')}{body.comparable && !body.identical ? ` · ${t('COMPARE.BODY_COUNTS', { added: body.added, removed: body.removed })}` : ''}
            </div>
            <BodyComparison body={body} />
          </div>
        </>
      )}
    </StyledWrapper>
  );
};

export default ResponseCompare;
