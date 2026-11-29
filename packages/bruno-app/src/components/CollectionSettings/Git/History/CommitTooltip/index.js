import { relativeDate } from 'utils/common';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const formatDate = (date) => new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** The basics of a commit, shown while the pointer is on its node in the graph. */
const CommitTooltip = ({ commit, left }) => {
  const { t } = useTranslation();
  return (
    <StyledWrapper style={{ left }} role="tooltip" data-testid="git-commit-tooltip">
      <div className="tooltip-message">{commit.message}</div>
      <div className="tooltip-line">{commit.author}</div>
      <div className="tooltip-line">
        {formatDate(commit.date)} · {relativeDate(commit.date)}
      </div>
      <div className="tooltip-line">
        <span className="tooltip-hash">{commit.hash.slice(0, 7)}</span>
        {commit.refs.length > 0 && ` · ${commit.refs.join(', ')}`}
        {commit.parents.length > 1 && ` · ${t('GIT.MERGE')}`}
      </div>
    </StyledWrapper>
  );
};

export default CommitTooltip;
