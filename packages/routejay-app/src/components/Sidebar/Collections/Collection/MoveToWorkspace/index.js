import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import Modal from 'components/Modal';
import { useDispatch, useSelector } from 'react-redux';
import { moveCollectionToWorkspace } from 'providers/ReduxStore/slices/collections/actions';
import { findCollectionByUid, flattenItems, isItemARequest, hasRequestChanges } from 'utils/collections/index';
import filter from 'lodash/filter';
import routejayPath from 'utils/common/path';
import ConfirmMoveDrafts from './ConfirmMoveDrafts';
import StyledWrapper from './StyledWrapper';
import { getWorkspaceDisplayName } from 'utils/workspaces';
import { useTranslation } from 'react-i18next';

const MoveToWorkspace = ({ onClose, collectionUid }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const collection = useSelector((state) => findCollectionByUid(state.collections.collections, collectionUid));
  const activeWorkspace = useSelector((state) =>
    state.workspaces.workspaces.find((w) => w.uid === state.workspaces.activeWorkspaceUid)
  );
  const [isMoving, setIsMoving] = useState(false);

  // Detect unsaved drafts in the collection
  const drafts = useMemo(() => {
    if (!collection) return [];
    const items = flattenItems(collection.items);
    return filter(items, (item) => isItemARequest(item) && hasRequestChanges(item));
  }, [collection]);

  const onConfirm = () => {
    if (!collection) {
      toast.error(t('SIDEBAR.COLLECTION_NOT_FOUND'));
      onClose();
      return;
    }
    if (isMoving) {
      return;
    }
    setIsMoving(true);
    dispatch(moveCollectionToWorkspace(collection.uid))
      .then(() => {
        toast.success(t('SIDEBAR.COLLECTION_MOVED_INTO_WORKSPACE'));
        onClose();
      })
      .catch((err) => {
        toast.error(err?.message || t('SIDEBAR.AN_ERROR_OCCURRED_WHILE_MOVING_THE'));
        setIsMoving(false);
      });
  };

  if (!collection) {
    return <div>{t('SIDEBAR.COLLECTION_NOT_FOUND')}</div>;
  }

  if (!activeWorkspace?.pathname) {
    return null;
  }

  // Save or discard unsaved drafts before moving
  if (drafts.length > 0) {
    return <ConfirmMoveDrafts onClose={onClose} collection={collection} collectionUid={collectionUid} />;
  }

  const targetLocation = routejayPath.join(activeWorkspace.pathname, 'collections');

  return (
    <StyledWrapper>
      <Modal
        size="sm"
        title={t('SIDEBAR.MOVE_INTO_WORKSPACE')}
        confirmText={isMoving ? 'Moving...' : t('SIDEBAR.MOVE')}
        confirmDisabled={isMoving}
        handleConfirm={onConfirm}
        handleCancel={onClose}
      >
        <p className="mb-4">
          {t('SIDEBAR.THIS_WILL_MOVE_THE_FOLLOWING_COLLECTION', { name: getWorkspaceDisplayName(activeWorkspace) })}
        </p>
        <div className="collection-info-card">
          <div className="collection-name">{collection.name}</div>
          <div className="collection-path">{collection.pathname}</div>
        </div>
        <div className="mt-3 collection-info-card">
          <div className="collection-label">{t('SIDEBAR.DESTINATION')}</div>
          <div className="collection-path">{targetLocation}</div>
        </div>
        <p className="mt-4 text-muted text-sm">
          {t('SIDEBAR.THE_COLLECTION_RELOADS_FROM_ITS_NEW')}
        </p>
      </Modal>
    </StyledWrapper>
  );
};

export default MoveToWorkspace;
