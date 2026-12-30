import { useState } from 'react';
import classnames from 'classnames';
import { IconGitBranch, IconCaretDown, IconArrowDown, IconArrowUp, IconRefresh, IconCloudDownload, IconBrandGithub, IconBrandGitlab, IconWorld, IconDeviceDesktop } from '@tabler/icons';
import MenuDropdown from 'ui/MenuDropdown';
import Button from 'ui/Button';
import useGitRepository from 'hooks/useGitRepository';
import { describeRemote } from 'utils/git-collection';
import Changes from './Changes';
import History from './History';
import Blame from './Blame';
import Stashes from './Stashes';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const NEW_BRANCH_ID = 'git-new-branch';

const SERVICE_ICONS = { GitHub: IconBrandGithub, GitLab: IconBrandGitlab };

// Where the collection is connected: the project on the hosting service, or nothing but this computer.
// Clicking it opens the row where the remote is connected, changed or removed.
const Connection = ({ remoteUrl, onEdit }) => {
  const { t } = useTranslation();
  const remote = describeRemote(remoteUrl);
  if (!remote) {
    return (
      <span className="connection" title={t('GIT.NO_REMOTE_TITLE')} data-testid="git-connection">
        <IconDeviceDesktop size={14} strokeWidth={1.5} />
        <span>{t('GIT.ONLY_THIS_COMPUTER')}</span>
        <button type="button" className="connection-link" onClick={onEdit} data-testid="git-connect">
          {t('GIT.CONNECT_REMOTE')}
        </button>
      </span>
    );
  }
  const Icon = SERVICE_ICONS[remote.service] || IconWorld;
  return (
    <button type="button" className="connection connection-button" title={t('GIT.REMOTE_CLICK_TO_CHANGE', { url: remoteUrl })} onClick={onEdit} data-testid="git-connection">
      <Icon size={14} strokeWidth={1.5} />
      <span className="connection-project">{remote.project}</span>
      {remote.service && <span>{t('GIT.ON_SERVICE', { service: remote.service })}</span>}
    </button>
  );
};

/**
 * Version control for this collection. It only ever shows and touches the collection's own folder, even when
 * the repository around it holds more.
 */
const Git = ({ collection }) => {
  const { t } = useTranslation();
  const git = useGitRepository(collection.pathname);
  const { overview, run, refresh } = git;
  const [view, setView] = useState('changes');
  const [isNamingBranch, setIsNamingBranch] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [syncing, setSyncing] = useState(null);
  const [remoteDraft, setRemoteDraft] = useState(null);

  if (!overview) {
    return null;
  }

  if (!overview.gitAvailable) {
    return (
      <StyledWrapper>
        <div className="placeholder" data-testid="git-not-installed">
          <p>{t('GIT.NOT_INSTALLED')}</p>
        </div>
      </StyledWrapper>
    );
  }

  if (!overview.isRepository) {
    return (
      <StyledWrapper>
        <div className="placeholder" data-testid="git-not-a-repository">
          <p>{t('GIT.NOT_A_REPOSITORY')}</p>
          <Button size="sm" onClick={() => run('init')} data-testid="git-init">
            {t('GIT.INIT')}
          </Button>
        </div>
      </StyledWrapper>
    );
  }

  if (overview.untrustedCommands) {
    return (
      <StyledWrapper>
        <div className="placeholder" data-testid="git-untrusted">
          <p>{t('GIT.UNTRUSTED')}</p>
          <ul className="untrusted-commands">
            {overview.untrustedCommands.map((entry) => (
              <li key={entry}><code>{entry}</code></li>
            ))}
          </ul>
          <Button size="sm" onClick={() => run('trust')} data-testid="git-trust">
            {t('GIT.TRUST')}
          </Button>
        </div>
      </StyledWrapper>
    );
  }

  const sync = async (action) => {
    setSyncing(action);
    await run('sync', { action });
    setSyncing(null);
  };

  const isEditingRemote = remoteDraft !== null;

  const saveRemote = async () => {
    // Unchanged means leave it alone: the address shown has its credentials removed, and writing it back
    // would strip them from the real one.
    if (remoteDraft.trim() === (overview.remoteUrl || '')) {
      setRemoteDraft(null);
      return;
    }
    const { ok } = await run('set-remote', { remoteUrl: remoteDraft });
    if (ok) {
      setRemoteDraft(null);
    }
  };

  const disconnectRemote = async () => {
    const { ok } = await run('remove-remote');
    if (ok) {
      setRemoteDraft(null);
    }
  };

  const createBranch = async () => {
    const { ok } = await run('checkout-branch', { branchName: branchName.trim(), create: true });
    if (ok) {
      setBranchName('');
      setIsNamingBranch(false);
    }
  };

  const branchItems = [
    {
      name: t('GIT.SWITCH_BRANCH'),
      options: overview.branches.map((branch) => ({
        id: branch,
        label: branch,
        onClick: () => branch !== overview.currentBranch && run('checkout-branch', { branchName: branch })
      }))
    },
    { name: '', options: [{ id: NEW_BRANCH_ID, label: t('GIT.NEW_BRANCH_MENU'), onClick: () => setIsNamingBranch(true) }] }
  ];

  const pendingCount = overview.staged.length + overview.unstaged.length + overview.conflicted.length;
  const views = [
    { id: 'changes', label: pendingCount ? `${t('GIT.VIEW_CHANGES')} · ${pendingCount}` : t('GIT.VIEW_CHANGES') },
    { id: 'history', label: t('GIT.VIEW_HISTORY') },
    { id: 'requests', label: t('GIT.VIEW_BY_REQUEST') },
    { id: 'stashes', label: t('GIT.VIEW_PUT_ASIDE') }
  ];

  return (
    <StyledWrapper data-testid="git-panel">
      <div className="git-bar">
        <MenuDropdown items={branchItems} selectedItemId={overview.currentBranch} data-testid="git-branch-menu">
          <button type="button" className="branch-button" data-testid="git-branch">
            <IconGitBranch size={14} strokeWidth={1.5} />
            <span className="branch-name">{overview.currentBranch || t('GIT.NO_BRANCH')}</span>
            <IconCaretDown size={12} strokeWidth={2} />
          </button>
        </MenuDropdown>

        <Connection remoteUrl={overview.remoteUrl} onEdit={() => setRemoteDraft(overview.remoteUrl || '')} />

        {overview.hasRemote && (
          <>
            <button type="button" className="bar-action" onClick={() => sync('pull')} disabled={Boolean(syncing)} title={t('GIT.PULL_TITLE')} data-testid="git-pull">
              <IconArrowDown size={14} strokeWidth={1.5} />
              {t('GIT.PULL')}{overview.behind ? ` ${overview.behind}` : ''}
            </button>
            <button type="button" className="bar-action" onClick={() => sync('push')} disabled={Boolean(syncing)} title={t('GIT.PUSH_TITLE')} data-testid="git-push">
              <IconArrowUp size={14} strokeWidth={1.5} />
              {t('GIT.PUSH')}{overview.ahead ? ` ${overview.ahead}` : ''}
            </button>
            <button type="button" className="bar-action" onClick={() => sync('fetch')} disabled={Boolean(syncing)} title={t('GIT.FETCH_TITLE')} data-testid="git-fetch">
              <IconCloudDownload size={14} strokeWidth={1.5} />
              {t('GIT.FETCH')}
            </button>
          </>
        )}

        <span className="bar-spacer" />
        <button type="button" className="bar-action" onClick={refresh} title={t('GIT.RELOAD')} data-testid="git-refresh">
          <IconRefresh size={14} strokeWidth={1.5} />
        </button>
      </div>

      {isEditingRemote && (
        <div className="new-branch" data-testid="git-remote-form">
          <input
            className="new-branch-name remote-address"
            placeholder={t('GIT.REMOTE_PLACEHOLDER')}
            value={remoteDraft}
            autoFocus
            onChange={(event) => setRemoteDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && remoteDraft.trim()) saveRemote();
              if (event.key === 'Escape') setRemoteDraft(null);
            }}
            data-testid="git-remote-address"
          />
          <Button size="sm" onClick={saveRemote} disabled={!remoteDraft.trim()} data-testid="git-remote-save">
            {overview.hasRemote ? t('GIT.SAVE') : t('GIT.CONNECT')}
          </Button>
          {overview.hasRemote && (
            <Button size="sm" variant="ghost" color="danger" onClick={disconnectRemote} data-testid="git-remote-disconnect">
              {t('GIT.DISCONNECT')}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setRemoteDraft(null)}>
            {t('GIT.CANCEL')}
          </Button>
        </div>
      )}

      {isNamingBranch && (
        <div className="new-branch">
          <input
            className="new-branch-name"
            placeholder={t('GIT.NEW_BRANCH_PLACEHOLDER')}
            value={branchName}
            autoFocus
            onChange={(event) => setBranchName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && branchName.trim()) createBranch();
              if (event.key === 'Escape') setIsNamingBranch(false);
            }}
            data-testid="git-new-branch-name"
          />
          <Button size="sm" onClick={createBranch} disabled={!branchName.trim()} data-testid="git-new-branch-create">
            {t('GIT.CREATE_BRANCH')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setIsNamingBranch(false)}>
            {t('GIT.CANCEL')}
          </Button>
        </div>
      )}

      <div className="views" role="tablist">
        {views.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={view === id}
            className={classnames('view', { active: view === id })}
            onClick={() => setView(id)}
            data-testid={`git-view-${id}`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === 'changes' && <Changes collection={collection} git={git} />}
      {view === 'history' && <History collection={collection} git={git} />}
      {view === 'requests' && <Blame collection={collection} git={git} />}
      {view === 'stashes' && <Stashes git={git} />}
    </StyledWrapper>
  );
};

export default Git;
