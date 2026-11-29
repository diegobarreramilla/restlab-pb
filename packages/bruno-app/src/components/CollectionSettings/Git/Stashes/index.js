import { useState } from 'react';
import Button from 'ui/Button';
import { relativeDate } from 'utils/common';
import useGitQuery from 'hooks/useGitQuery';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

/** Put unfinished changes aside and bring them back later, for example to switch branch with a clean collection. */
const Stashes = ({ git }) => {
  const { t } = useTranslation();
  const { overview, run } = git;
  const { data: stashes } = useGitQuery({ invoke: git.invoke, action: 'stash-list', version: git.version });
  const [message, setMessage] = useState('');

  const hasChanges = overview.staged.length + overview.unstaged.length > 0;

  const create = async () => {
    const { ok } = await run('stash-create', { message });
    if (ok) {
      setMessage('');
    }
  };

  return (
    <StyledWrapper data-testid="git-stashes">
      <div className="stash-form">
        <input
          className="stash-message"
          placeholder={t('GIT.STASH_NAME_PLACEHOLDER')}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          data-testid="git-stash-message"
        />
        <Button size="sm" variant="outline" onClick={create} disabled={!hasChanges} data-testid="git-stash-create">
          {t('GIT.STASH_CREATE')}
        </Button>
      </div>
      <div className="hint">
        {hasChanges
          ? t('GIT.STASH_HINT')
          : t('GIT.STASH_NOTHING_PENDING')}
      </div>

      {stashes?.map((stash) => (
        <div key={stash.hash} className="stash" data-testid="git-stash-row">
          <span className="stash-name">{stash.message}</span>
          <span className="stash-meta">{relativeDate(stash.date)}</span>
          <button type="button" className="stash-action" onClick={() => run('stash-apply', { index: stash.index })} data-testid="git-stash-apply">
            {t('GIT.STASH_APPLY')}
          </button>
          <button type="button" className="stash-action danger" onClick={() => run('stash-drop', { index: stash.index })} data-testid="git-stash-drop">
            {t('GIT.STASH_DROP')}
          </button>
        </div>
      ))}
      {stashes && !stashes.length && <div className="empty">{t('GIT.STASH_EMPTY')}</div>}
    </StyledWrapper>
  );
};

export default Stashes;
