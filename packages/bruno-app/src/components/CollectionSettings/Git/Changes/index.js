import { useState } from 'react';
import Button from 'ui/Button';
import useSecretFindings from 'hooks/useSecretFindings';
import { describeRepositoryFile } from 'utils/git-collection';
import FileRow from '../FileRow';
import FileDiff from '../FileDiff';
import ConflictMixer from '../ConflictMixer';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const MAX_NAMES_IN_SUMMARY = 5;

// "ping, list users and 3 more": enough to recognize the commit without repeating the whole list.
const listNames = (names, t) => {
  const shown = names.slice(0, MAX_NAMES_IN_SUMMARY).join(', ');
  return names.length > MAX_NAMES_IN_SUMMARY ? t('GIT.NAMES_AND_MORE', { names: shown, count: names.length - MAX_NAMES_IN_SUMMARY }) : shown;
};

/**
 * What is different from the last commit, in two lists like any Git client: what will go into the next commit
 * and what will not yet. Selecting a file shows its change below.
 */
const Changes = ({ collection, git }) => {
  const { t } = useTranslation();
  const { overview, run } = git;
  const secretFindings = useSecretFindings(collection);
  const [selected, setSelected] = useState(null);
  const [discarding, setDiscarding] = useState(null);
  const [message, setMessage] = useState('');
  const [isCommitting, setIsCommitting] = useState(false);

  const { staged, unstaged, conflicted } = overview;
  const describe = (file) => describeRepositoryFile(collection, overview, file.path);
  const isSelected = (file, source) => selected?.path === file.path && selected?.source === source;
  const stillListed = selected && (selected.source === 'staged' ? staged : unstaged).some((file) => file.path === selected.path);

  const discard = async (file) => {
    if (discarding !== file.path) {
      setDiscarding(file.path);
      return;
    }
    setDiscarding(null);
    await run('discard', { files: [file.path] });
  };

  const commit = async () => {
    setIsCommitting(true);
    const { ok } = await run('commit', { message });
    setIsCommitting(false);
    if (ok) {
      setMessage('');
      setSelected(null);
    }
  };

  const hasNothing = !staged.length && !unstaged.length && !conflicted.length && !overview.isMerging;
  const selectedConflict = selected?.source === 'conflict' && conflicted.some((file) => file.path === selected.path);
  const canFinishMerge = overview.isMerging && !conflicted.length && !overview.conflictedOutsideCollection;

  return (
    <StyledWrapper data-testid="git-changes">
      {overview.isMerging && (
        <div className="conflicts" data-testid="git-conflicts">
          <div>
            {conflicted.length > 0
              ? t('GIT.MERGE_STOPPED', { count: conflicted.length })
              : overview.conflictedOutsideCollection > 0
                ? t('GIT.CONFLICTS_ELSEWHERE', { count: overview.conflictedOutsideCollection })
                : t('GIT.CONFLICTS_SETTLED')}
          </div>
          <div className="conflict-actions">
            {canFinishMerge && (
              <Button size="sm" onClick={() => run('finish-merge')} data-testid="git-finish-merge">
                {t('GIT.FINISH_MERGE')}
              </Button>
            )}
            <button type="button" className="section-action" onClick={() => run('abort-merge')} data-testid="git-abort-merge">
              {t('GIT.ABORT_MERGE')}
            </button>
          </div>
        </div>
      )}

      {conflicted.length > 0 && (
        <>
          <div className="section-head">
            <span>{t('GIT.IN_CONFLICT')} · {conflicted.length}</span>
          </div>
          <div role="listbox" data-testid="git-conflicted-list">
            {conflicted.map((file) => {
              const { name, pathInCollection } = describe(file);
              return (
                <FileRow
                  key={file.path}
                  name={name}
                  path={pathInCollection}
                  status="conflicted"
                  selected={isSelected(file, 'conflict')}
                  onSelect={() => setSelected({ path: file.path, source: 'conflict', title: name })}
                  actions={[
                    { label: t('GIT.KEEP_MINE'), onClick: () => run('resolve-conflict', { filePath: file.path, side: 'ours' }), testId: 'git-keep-mine' },
                    { label: t('GIT.TAKE_THEIRS'), onClick: () => run('resolve-conflict', { filePath: file.path, side: 'theirs' }), testId: 'git-take-theirs' }
                  ]}
                />
              );
            })}
          </div>
          {selectedConflict && (
            <>
              <FileDiff git={git} filePath={selected.path} title={selected.title} source="conflict" />
              <ConflictMixer git={git} filePath={selected.path} />
            </>
          )}
        </>
      )}

      {hasNothing && <div className="empty" data-testid="git-no-changes">{t('GIT.NO_CHANGES')}</div>}
      {overview.tooManyFiles && <div className="note">{t('GIT.TOO_MANY_FILES')}</div>}

      {staged.length > 0 && (
        <>
          <div className="section-head">
            <span>{t('GIT.STAGED')} · {staged.length}</span>
            <button type="button" className="section-action" onClick={() => run('unstage', { files: staged.map((file) => file.path) })} data-testid="git-unstage-all">
              {t('GIT.UNSTAGE_ALL')}
            </button>
          </div>
          <div role="listbox" data-testid="git-staged-list">
            {staged.map((file) => {
              const { name, pathInCollection } = describe(file);
              return (
                <FileRow
                  key={file.path}
                  name={name}
                  path={pathInCollection}
                  status={file.status}
                  selected={isSelected(file, 'staged')}
                  onSelect={() => setSelected({ path: file.path, source: 'staged', title: name })}
                  actions={[{ label: t('GIT.UNSTAGE'), onClick: () => run('unstage', { files: [file.path] }), testId: 'git-unstage' }]}
                />
              );
            })}
          </div>
        </>
      )}

      {unstaged.length > 0 && (
        <>
          <div className="section-head">
            <span>{t('GIT.VIEW_CHANGES')} · {unstaged.length}</span>
            <button type="button" className="section-action" onClick={() => run('stage', { files: unstaged.map((file) => file.path) })} data-testid="git-stage-all">
              {t('GIT.STAGE_ALL')}
            </button>
          </div>
          <div role="listbox" data-testid="git-unstaged-list">
            {unstaged.map((file) => {
              const { name, pathInCollection } = describe(file);
              return (
                <FileRow
                  key={file.path}
                  name={name}
                  path={pathInCollection}
                  status={file.status}
                  selected={isSelected(file, 'unstaged')}
                  onSelect={() => setSelected({ path: file.path, source: 'unstaged', title: name })}
                  actions={[
                    { label: t('GIT.STAGE'), onClick: () => run('stage', { files: [file.path] }), testId: 'git-stage' },
                    {
                      label: discarding === file.path ? t('GIT.DISCARD_CONFIRM') : t('GIT.DISCARD'),
                      onClick: () => discard(file),
                      danger: true,
                      testId: 'git-discard'
                    }
                  ]}
                />
              );
            })}
          </div>
        </>
      )}

      {staged.length > 0 && !overview.isMerging && (
        <>
          <div className="note commit-summary" data-testid="git-commit-summary">
            {t('GIT.COMMIT_WILL_SAVE', { count: staged.length, names: listNames(staged.map((file) => describe(file).name), t) })}
            {unstaged.length > 0 && ` ${t('GIT.OTHER_CHANGES_OUT', { count: unstaged.length })}`}
          </div>
          <div className="commit-box">
            <textarea
              className="commit-message"
              rows={2}
              placeholder={t('GIT.COMMIT_PLACEHOLDER')}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              data-testid="git-commit-message"
            />
            <Button size="sm" onClick={commit} disabled={!message.trim()} loading={isCommitting} data-testid="git-commit">
              {t('GIT.COMMIT_FILES', { count: staged.length })}
            </Button>
          </div>
          {overview.stagedOutsideCollection > 0 && (
            <div className="note" data-testid="git-staged-outside">
              {t('GIT.STAGED_OUTSIDE', { count: overview.stagedOutsideCollection })}
            </div>
          )}
          {secretFindings.length > 0 && (
            <div className="note warning" data-testid="git-commit-secrets">
              {t('GIT.COMMIT_SECRETS', { count: secretFindings.length })}
            </div>
          )}
        </>
      )}

      {stillListed && selected.source !== 'conflict' && <FileDiff git={git} filePath={selected.path} title={selected.title} source={selected.source} />}
    </StyledWrapper>
  );
};

export default Changes;
