import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { IconStethoscope, IconChevronDown, IconChevronRight } from '@tabler/icons';
import useCollectionCheck from 'hooks/useCollectionCheck';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { findItemInCollection, getDefaultRequestPaneTab } from 'utils/collections/index';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const MAX_ROWS = 50;

const Variable = ({ name }) => <span className="check-name">{`{{${name}}}`}</span>;

const describeFinding = (finding) => {
  switch (finding.kind) {
    case 'undefined-variable':
      return <Trans i18nKey="COLLECTION_CHECK.UNDEFINED_VARIABLE" components={{ variable: <Variable name={finding.name} /> }} />;
    case 'variable-missing-in-environments':
      return (
        <Trans
          i18nKey="COLLECTION_CHECK.MISSING_IN_ENVIRONMENTS"
          values={{ environments: finding.environments.join(', ') }}
          components={{ variable: <Variable name={finding.name} /> }}
        />
      );
    case 'empty-url':
      return <Trans i18nKey="COLLECTION_CHECK.EMPTY_URL" />;
    case 'duplicate-name':
      return <Trans i18nKey="COLLECTION_CHECK.DUPLICATE_NAME" values={{ count: finding.count, name: finding.name }} components={{ name: <span className="check-name" /> }} />;
    default:
      return null;
  }
};

// The engine names the collection's own settings in English; show that place in the interface language.
const pathLabel = (path, t) => path.map((part, index) => (index === 0 && part === 'Collection settings' ? t('COLLECTION_CHECK.COLLECTION_SETTINGS') : part)).join(' / ');

// Appears only when something in the collection will go wrong on send, and says where.
const CollectionCheck = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const findings = useCollectionCheck(collection);
  const [isOpen, setIsOpen] = useState(false);

  if (!findings.length) {
    return null;
  }

  const openLocation = ({ location }) => {
    if (location.type === 'environment') {
      dispatch(addTab({ uid: `${collection.uid}-environment-settings`, collectionUid: collection.uid, type: 'environment-settings' }));
      return;
    }
    const item = location.uid ? findItemInCollection(collection, location.uid) : null;
    if (!item) {
      return;
    }
    if (location.type === 'folder') {
      dispatch(addTab({ uid: item.uid, collectionUid: collection.uid, type: 'folder-settings', pathname: item.pathname }));
    } else {
      dispatch(addTab({ uid: item.uid, collectionUid: collection.uid, requestPaneTab: getDefaultRequestPaneTab(item) }));
    }
  };

  const canOpen = (finding) => finding.location.type !== 'collection';

  return (
    <StyledWrapper data-testid="collection-check">
      <button
        type="button"
        className="check-summary"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        data-testid="collection-check-toggle"
      >
        <IconStethoscope size={16} strokeWidth={1.5} className="flex-shrink-0" />
        <span className="flex-1">{t('COLLECTION_CHECK.SUMMARY', { count: findings.length })}</span>
        {isOpen ? <IconChevronDown size={14} strokeWidth={1.5} /> : <IconChevronRight size={14} strokeWidth={1.5} />}
      </button>

      {isOpen && (
        <div className="check-list" data-testid="collection-check-list">
          {findings.slice(0, MAX_ROWS).map((finding) => (
            <div key={`${finding.kind}|${finding.path.join('/')}|${finding.name}`} className="check-row" data-testid="collection-check-row">
              {canOpen(finding) ? (
                <button type="button" className="check-location" onClick={() => openLocation(finding)} data-testid="collection-check-open">
                  {pathLabel(finding.path, t) || collection.name}
                </button>
              ) : (
                pathLabel(finding.path, t)
              )}
              {' · '}
              {describeFinding(finding)}
            </div>
          ))}
          {findings.length > MAX_ROWS && <div className="check-row">{t('COLLECTION_CHECK.MORE', { count: findings.length - MAX_ROWS })}</div>}
        </div>
      )}
    </StyledWrapper>
  );
};

export default CollectionCheck;
