import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { IconGitCompare, IconChevronDown, IconChevronRight } from '@tabler/icons';
import useCodeDrift from 'hooks/useCodeDrift';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { findItemInCollection, getDefaultRequestPaneTab } from 'utils/collections/index';
import StyledWrapper from './StyledWrapper';
import { Trans, useTranslation } from 'react-i18next';

const MAX_ROWS = 50;

const routeLabel = (route) => `${route.method} ${route.path}`;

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
    default:
      return null;
  }
};

const rowKey = (finding, index) => `${index}|${finding.kind}|${finding.request?.uid ?? ''}`;

// Appears only when the requests of the collection and the routes of its linked project disagree.
const CodeDrift = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const findings = useCodeDrift(collection);
  const [isOpen, setIsOpen] = useState(false);

  if (!findings.length) {
    return null;
  }

  const openRequest = (uid) => {
    const item = findItemInCollection(collection, uid);
    if (item) dispatch(addTab({ uid: item.uid, collectionUid: collection.uid, requestPaneTab: getDefaultRequestPaneTab(item) }));
  };

  return (
    <StyledWrapper data-testid="code-drift">
      <button type="button" className="drift-summary" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} data-testid="code-drift-toggle">
        <IconGitCompare size={16} strokeWidth={1.5} className="flex-shrink-0" />
        <span className="flex-1">{t('CODE_DRIFT.SUMMARY', { count: findings.length })}</span>
        {isOpen ? <IconChevronDown size={14} strokeWidth={1.5} /> : <IconChevronRight size={14} strokeWidth={1.5} />}
      </button>

      {isOpen && (
        <div className="drift-list" data-testid="code-drift-list">
          {findings.slice(0, MAX_ROWS).map((finding, index) => (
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
            </div>
          ))}
          {findings.length > MAX_ROWS && <div className="drift-row">{t('CODE_DRIFT.MORE', { count: findings.length - MAX_ROWS })}</div>}
        </div>
      )}
    </StyledWrapper>
  );
};

export default CodeDrift;
