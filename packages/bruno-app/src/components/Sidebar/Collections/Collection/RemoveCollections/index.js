import React, { useMemo } from 'react';
import toast from 'react-hot-toast';
import Modal from 'components/Modal';
import { useDispatch, useSelector } from 'react-redux';
import { removeCollection } from 'providers/ReduxStore/slices/collections/actions';
import { findCollectionByUid, getCollectionDrafts } from 'utils/collections/index';
import ConfirmCollectionCloseDrafts from './ConfirmCollectionCloseDrafts';
import StyledWrapper from './StyledWrapper';
import { clearSidebarSelection } from 'providers/ReduxStore/slices/collections';
import Portal from 'ui/Portal';
import { APP_NAME } from 'utils/branding';
import { useTranslation } from 'react-i18next';

const RemoveCollections = ({ onClose, collectionUid, collectionUids }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const allCollections = useSelector((state) => state.collections.collections || []);

  const targetUids = useMemo(() => {
    return collectionUids || (collectionUid ? [collectionUid] : []);
  }, [collectionUid, collectionUids]);

  const collections = useMemo(() => {
    return targetUids
      .map((uid) => findCollectionByUid(allCollections, uid))
      .filter(Boolean);
  }, [allCollections, targetUids]);

  // Detect drafts in the collections
  const drafts = useMemo(() => {
    const { requestDrafts, transientDrafts, folderDrafts, collectionDrafts } = getCollectionDrafts(collections);
    return [...requestDrafts, ...transientDrafts, ...collectionDrafts, ...folderDrafts];
  }, [collections]);

  const onConfirm = () => {
    if (!collections.length) {
      toast.error(t('SIDEBAR.COLLECTION_NOT_FOUND'));
      onClose();
      return;
    }

    const removalPromises = collections.map((collection) => dispatch(removeCollection(collection.uid)));

    Promise.allSettled(removalPromises).then((results) => {
      const failedCollections = [];
      results.forEach((result, index) => {
        if (result.status === 'rejected') {
          failedCollections.push(collections[index]);
          console.error(`Error closing collection ${collections[index].name}:`, result.reason);
        }
      });

      if (failedCollections.length === 0) {
        toast.success(t('SIDEBAR.COLLECTIONS_REMOVED', { count: collections.length }));
        dispatch(clearSidebarSelection());
        onClose();
      } else {
        const failedNames = failedCollections.map((c) => c.name).join(', ');
        toast.error(t('SIDEBAR.FAILED_TO_REMOVE', { failedNames }));
      }
    });
  };

  if (!collections.length) {
    return <div>{t('SIDEBAR.COLLECTION_NOT_FOUND')}</div>;
  }

  // If there are drafts, show the draft confirmation modal
  if (drafts.length > 0) {
    return <ConfirmCollectionCloseDrafts onClose={onClose} collectionUids={targetUids} />;
  }

  const isMultiple = collections.length > 1;

  // Otherwise, show the standard remove confirmation modal
  return (
    <Portal>
      <StyledWrapper>
        <Modal
          size="sm"
          title={t('SIDEBAR.REMOVE_COLLECTIONS', { count: collections.length })}
          confirmText={isMultiple ? t('SIDEBAR.REMOVE_ALL') : t('COMMON.REMOVE')}
          confirmButtonColor="danger"
          handleConfirm={onConfirm}
          handleCancel={onClose}
        >
          <p className="mb-4">
            {isMultiple
              ? t('SIDEBAR.ARE_YOU_SURE_YOU_WANT_TO_5', { length: collections.length })
              : t('SIDEBAR.ARE_YOU_SURE_YOU_WANT_TO_6', { APP_NAME })}
          </p>

          <div className="collections-list-container">
            {collections.map((c) => (
              <div key={c.uid} className="collection-info-card">
                <div className="collection-name">{c.name}</div>
                <div className="collection-path">{c.pathname}</div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-muted text-sm">
            {t('SIDEBAR.STILL_AVAILABLE_ON_DISK', { count: collections.length })}
          </p>
        </Modal>
      </StyledWrapper>
    </Portal>
  );
};

export default RemoveCollections;
