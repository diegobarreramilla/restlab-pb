import { useDeferredValue } from 'react';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import useCodeDrift from 'hooks/useCodeDrift';
import useProjectRoutes from 'hooks/useProjectRoutes';
import { updateSettingsSelectedTab } from 'providers/ReduxStore/slices/collections';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import StyledWrapper from './StyledWrapper';

const DifferenceCount = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  // The sidebar is always on screen: the comparison waits for the typing that changed the collection.
  const { findings } = useCodeDrift(useDeferredValue(collection));
  if (!findings.length) return null;

  const openOverview = () => {
    dispatch(updateSettingsSelectedTab({ collectionUid: collection.uid, tab: 'overview' }));
    dispatch(addTab({ uid: collection.uid, collectionUid: collection.uid, type: 'collection-settings' }));
  };

  return (
    <StyledWrapper type="button" title={t('CODE_DRIFT.SUMMARY', { count: findings.length })} onClick={openOverview} data-testid="module-drift-notice">
      {t('MODULE_LIST.DIFFERENCES', { count: findings.length })}
    </StyledWrapper>
  );
};

/**
 * How many differences a collection has with the project it is linked to, and the way to their list. While the
 * collection loads, requests it already has look like routes nobody calls, so it stays silent.
 */
const DriftNotice = ({ collection }) => {
  const project = useProjectRoutes(collection);
  return project?.projectPath && !collection.isLoading ? <DifferenceCount collection={collection} /> : null;
};

export default DriftNotice;
