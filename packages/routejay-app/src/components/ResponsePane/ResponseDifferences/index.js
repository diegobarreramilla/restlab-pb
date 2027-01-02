import { useTranslation } from 'react-i18next';
import StyledWrapper from './StyledWrapper';

const SIGNS = { added: '+', removed: '-', same: ' ' };
const HEADER_CHANGE_LABELS = { added: 'COMPARE.HEADER_ADDED', removed: 'COMPARE.HEADER_REMOVED', changed: 'COMPARE.HEADER_CHANGED' };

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

/** What `compareResponses` found between two answers: status, headers and body. */
const ResponseDifferences = ({ comparison }) => {
  const { t } = useTranslation();
  const { status, headers, body } = comparison;

  if (comparison.identical) {
    return <StyledWrapper><div className="compare-note" data-testid="response-compare-identical">{t('COMPARE.IDENTICAL')}</div></StyledWrapper>;
  }

  return (
    <StyledWrapper>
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
    </StyledWrapper>
  );
};

export default ResponseDifferences;
