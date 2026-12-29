import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { IconGitCompare, IconChevronDown, IconChevronRight, IconPlus } from '@tabler/icons';
import { proposeDriftFix } from '@routejay/common';
import useCodeDrift from 'hooks/useCodeDrift';
import useRouteCommits from 'hooks/useRouteCommits';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { findItemInCollection, getDefaultRequestPaneTab } from 'utils/collections/index';
import { proposeContractFix } from 'utils/contract-fix';
import CreateRequestsModal from './CreateRequestsModal';
import DriftFixModal from './DriftFixModal';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const MAX_ROWS = 50;
const MAX_CHANGES = 12;

const routeLabel = (route) => `${route.method} ${route.path}`;

// `src/routes/users.js:4` -> `src/routes/users.js`
const fileOf = (location) => /^(.+):\d+$/.exec(location || '')?.[1] || null;

const describeFinding = (finding) => {
  const route = <span className="drift-route" />;
  switch (finding.kind) {
    case 'new-route':
      return <Trans i18nKey="CODE_DRIFT.NEW_ROUTE" />;
    case 'missing-route':
      return <Trans i18nKey="CODE_DRIFT.MISSING_ROUTE" />;
    case 'method-changed':
      return <Trans i18nKey="CODE_DRIFT.METHOD_CHANGED" values={{ route: routeLabel(finding.route) }} components={{ route }} />;
    case 'route-renamed':
      return <Trans i18nKey="CODE_DRIFT.ROUTE_RENAMED" values={{ route: routeLabel(finding.route) }} components={{ route }} />;
    case 'param-renamed':
      return (
        <Trans
          i18nKey="CODE_DRIFT.PARAM_RENAMED"
          count={finding.params.length}
          values={{ params: finding.params.map(({ from, to }) => `:${from} → :${to}`).join(', ') }}
          components={{ route }}
        />
      );
    case 'contract':
      return <Trans i18nKey="CODE_DRIFT.CONTRACT" count={finding.changes.length} values={{ route: routeLabel(finding.route) }} components={{ route }} />;
    default:
      return null;
  }
};

const changeKey = ({ change, in: place, name }) => {
  if (change === 'type') return name ? 'CODE_DRIFT.CHANGE_TYPE' : 'CODE_DRIFT.CHANGE_WHOLE_TYPE';
  if (change === 'body-type') return 'CODE_DRIFT.CHANGE_BODY_TYPE';
  if (change === 'unknown') return place === 'query' ? 'CODE_DRIFT.CHANGE_UNKNOWN_QUERY' : 'CODE_DRIFT.CHANGE_UNKNOWN_BODY';
  if (!name) return 'CODE_DRIFT.CHANGE_NO_BODY';
  return { query: 'CODE_DRIFT.CHANGE_MISSING_QUERY', header: 'CODE_DRIFT.CHANGE_MISSING_HEADER' }[place] || 'CODE_DRIFT.CHANGE_MISSING_BODY';
};

// What a request sends differently from the description of its route, one difference per line.
const ContractChanges = ({ changes }) => {
  const { t } = useTranslation();
  return (
    <ul className="drift-changes" data-testid="code-drift-changes">
      {changes.slice(0, MAX_CHANGES).map((change) => (
        <li key={`${change.change}|${change.in}|${change.name}`}>
          <Trans
            i18nKey={changeKey(change)}
            values={{ name: change.name, actual: change.actual, expected: change.expected }}
            components={{ route: <span className="drift-route" /> }}
          />
        </li>
      ))}
      {changes.length > MAX_CHANGES && <li>{t('CODE_DRIFT.MORE', { count: changes.length - MAX_CHANGES })}</li>}
    </ul>
  );
};

const rowKey = (finding, index) => `${index}|${finding.kind}|${finding.request?.uid ?? ''}`;

// The last commit of the file that declares the route, with its message and author on hover. A file changed
// since then is said so: the change on disk, not that commit, may be what made the difference.
const LastCommit = ({ commit }) => {
  const { t } = useTranslation();
  return (
    <span className="drift-commit" title={`${commit.message || ''} · ${commit.author || ''}`} data-testid="code-drift-commit">
      {t(commit.uncommitted ? 'CODE_DRIFT.LAST_COMMIT_CHANGED' : 'CODE_DRIFT.LAST_COMMIT', { hash: String(commit.hash || '').slice(0, 7), date: String(commit.date || '').slice(0, 10) })}
    </span>
  );
};

// Appears only when the requests of the collection and the routes of its linked project disagree.
const CodeDrift = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { project, findings } = useCodeDrift(collection);
  const [isOpen, setIsOpen] = useState(false);
  const [timesOpened, setTimesOpened] = useState(0);
  // The request and the kind of the difference whose fix is shown. The fix comes from the current findings, so it follows the code and the file.
  const [fixing, setFixing] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const shown = findings.slice(0, MAX_ROWS);
  // Git runs only once the list is open: the files of the routes on screen, each once.
  const files = isOpen ? [...new Set(shown.map((finding) => fileOf(finding.route?.location)).filter(Boolean))].sort() : [];
  const commits = useRouteCommits(collection.pathname, files, timesOpened);

  if (!findings.length) {
    return null;
  }

  const toggle = () => {
    if (!isOpen) setTimesOpened(timesOpened + 1);
    setIsOpen(!isOpen);
  };

  // In File Mode a request is edited and saved as text, so a change to its fields would be lost.
  const canFix = !collection.fileMode;
  const fixFor = (finding) => (finding?.kind === 'contract' ? proposeContractFix(project, finding) : proposeDriftFix(finding));
  const fixItem = canFix && fixing && findItemInCollection(collection, fixing.uid);
  const fix = fixItem && fixFor(findings.find((finding) => finding.request?.uid === fixing.uid && finding.kind === fixing.kind));

  // While the collection loads, requests it already has look like routes nobody calls.
  const newRoutes = canFix && !collection.isLoading ? findings.filter(({ kind }) => kind === 'new-route').length : 0;

  const openRequest = (uid) => {
    const item = findItemInCollection(collection, uid);
    if (item) dispatch(addTab({ uid: item.uid, collectionUid: collection.uid, requestPaneTab: getDefaultRequestPaneTab(item) }));
  };

  return (
    <StyledWrapper data-testid="code-drift">
      <button type="button" className="drift-summary" onClick={toggle} aria-expanded={isOpen} data-testid="code-drift-toggle">
        <IconGitCompare size={16} strokeWidth={1.5} className="flex-shrink-0" />
        <span className="flex-1">{t('CODE_DRIFT.SUMMARY', { count: findings.length })}</span>
        {isOpen ? <IconChevronDown size={14} strokeWidth={1.5} /> : <IconChevronRight size={14} strokeWidth={1.5} />}
      </button>
      {newRoutes > 0 && (
        <button type="button" className="drift-create" onClick={() => setIsCreating(true)} data-testid="code-drift-create">
          <IconPlus size={14} strokeWidth={1.5} className="flex-shrink-0" />
          {t('CODE_DRIFT.CREATE', { count: newRoutes })}
        </button>
      )}

      {isOpen && (
        <div className="drift-list" data-testid="code-drift-list">
          {shown.map((finding, index) => (
            <div key={rowKey(finding, index)} className="drift-row" data-testid="code-drift-row" data-kind={finding.kind}>
              {finding.request ? (
                <button type="button" className="drift-request" onClick={() => openRequest(finding.request.uid)} data-testid="code-drift-open">
                  {[...finding.request.folders, finding.request.name].join(' / ')}
                </button>
              ) : (
                <span className="drift-route">{routeLabel(finding.route)}</span>
              )}
              {' · '}
              {describeFinding(finding)}
              {finding.route?.location && <span className="drift-location">{finding.route.location}</span>}
              {canFix && fixFor(finding) && (
                <button type="button" className="drift-fix" onClick={() => setFixing({ uid: finding.request.uid, kind: finding.kind })} data-testid="code-drift-fix">
                  {t('CODE_DRIFT.FIX')}
                </button>
              )}
              {commits[fileOf(finding.route?.location)] && (
                <LastCommit commit={commits[fileOf(finding.route.location)]} />
              )}
              {finding.changes && <ContractChanges changes={finding.changes} />}
            </div>
          ))}
          {findings.length > MAX_ROWS && <div className="drift-row">{t('CODE_DRIFT.MORE', { count: findings.length - MAX_ROWS })}</div>}
        </div>
      )}
      {fix && <DriftFixModal collection={collection} item={fixItem} fix={fix} onClose={() => setFixing(null)} />}
      {isCreating && <CreateRequestsModal collection={collection} project={project} findings={findings} onClose={() => setIsCreating(false)} />}
    </StyledWrapper>
  );
};

export default CodeDrift;
