import { useState } from 'react';
import { diffLines } from 'diff';
import EndpointVisualDiff from 'components/OpenAPISyncTab/EndpointChangeSection/EndpointVisualDiff';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const toLines = (text) => text.replace(/\n$/, '').split('\n');

const TextDiff = ({ oldContent, newContent }) => {
  const parts = diffLines(oldContent || '', newContent || '');
  return (
    <pre className="diff-text" data-testid="git-diff-text">
      {parts.flatMap((part, partIndex) =>
        toLines(part.value).map((line, lineIndex) => {
          const kind = part.added ? 'added' : part.removed ? 'removed' : 'same';
          const sign = part.added ? '+' : part.removed ? '-' : ' ';
          return (
            <div key={`${partIndex}-${lineIndex}`} className={`diff-line ${kind}`}>
              {sign} {line}
            </div>
          );
        })
      )}
    </pre>
  );
};

/**
 * Two versions of a file, `data` being `{ oldContent, newContent, oldParsed, newParsed }`. A request is compared
 * as a request (URL, headers, body...); every file can also be seen as text, which is the only view for files
 * that are not requests.
 */
const ContentDiff = ({ data, loading, title, labels }) => {
  const { t } = useTranslation();
  const [showText, setShowText] = useState(false);

  const isRequest = Boolean(data?.oldParsed || data?.newParsed);
  const [oldLabel, newLabel] = labels;
  const asText = showText || !isRequest;

  return (
    <StyledWrapper data-testid="git-file-diff">
      <div className="diff-header">
        <span>{title}</span>
        {isRequest && (
          <button type="button" className="diff-toggle" onClick={() => setShowText(!showText)} data-testid="git-diff-toggle">
            {showText ? t('GIT.DIFF_SHOW_AS_REQUEST') : t('GIT.DIFF_SHOW_AS_TEXT')}
          </button>
        )}
      </div>
      {loading && !data ? (
        <div className="diff-empty">{t('GIT.LOADING')}</div>
      ) : !data ? (
        <div className="diff-empty">{t('GIT.DIFF_NOT_LOADED')}</div>
      ) : asText ? (
        <TextDiff oldContent={data.oldContent} newContent={data.newContent} />
      ) : (
        <div className="diff-body">
          <EndpointVisualDiff oldData={data.oldParsed || {}} newData={data.newParsed || {}} leftLabel={oldLabel} rightLabel={newLabel} />
        </div>
      )}
    </StyledWrapper>
  );
};

export default ContentDiff;
