import React, { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  saveRequest,
  saveMultipleRequests,
  saveMultipleCollections,
  saveMultipleFolders,
  removeCollection
} from 'providers/ReduxStore/slices/collections/actions';
import { clearSidebarSelection, deleteRequestDraft } from 'providers/ReduxStore/slices/collections';
import { findCollectionByUid, getCollectionDrafts } from 'utils/collections/index';
import { IconAlertTriangle, IconDeviceFloppy } from '@tabler/icons';
import Modal from 'components/Modal';
import toast from 'react-hot-toast';
import Button from 'ui/Button';
import Portal from 'ui/Portal';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const MAX_UNSAVED_REQUESTS_TO_SHOW = 5;

const ConfirmCollectionCloseDrafts = ({ onClose, collectionUids }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const allCollections = useSelector((state) => state.collections.collections || []);

  const targetUids = useMemo(() => {
    return collectionUids || [];
  }, [collectionUids]);

  const activeCollections = useMemo(() => {
    return targetUids.map((uid) => findCollectionByUid(allCollections, uid)).filter(Boolean);
  }, [allCollections, targetUids]);

  const {
    requestDrafts: currentRequestDrafts,
    transientDrafts: currentTransientDrafts,
    folderDrafts: currentFolderDrafts,
    collectionDrafts: currentCollectionDrafts
  } = useMemo(() => getCollectionDrafts(activeCollections), [activeCollections]);

  const allDraftsCount = currentRequestDrafts.length + currentTransientDrafts.length + currentFolderDrafts.length + currentCollectionDrafts.length;

  const handleRemoveCollections = async () => {
    let removedCount = 0;
    for (const c of activeCollections) {
      try {
        await dispatch(removeCollection(c.uid));
        removedCount++;
      } catch (error) {
        console.error(`Error closing collection ${c.name}:`, error);
        toast.error(error?.message || t('SIDEBAR.ERROR_REMOVING_COLLECTION', { name: c.name }));
      }
    }

    if (removedCount > 0) {
      toast.success(t('SIDEBAR.COLLECTIONS_REMOVED_COUNT', { count: removedCount }));
    }

    if (removedCount === activeCollections.length) {
      dispatch(clearSidebarSelection());
      onClose();
    }
  };

  const handleSaveAll = async () => {
    if (currentTransientDrafts.length > 0) {
      toast.error(t('SIDEBAR.PLEASE_SAVE_OR_DISCARD_TRANSIENT_REQUESTS'));
      return;
    }

    try {
      const savePromises = [];
      if (currentCollectionDrafts.length > 0) savePromises.push(dispatch(saveMultipleCollections(currentCollectionDrafts)));
      if (currentFolderDrafts.length > 0) savePromises.push(dispatch(saveMultipleFolders(currentFolderDrafts)));
      if (currentRequestDrafts.length > 0) savePromises.push(dispatch(saveMultipleRequests(currentRequestDrafts)));

      if (savePromises.length > 0) {
        await Promise.all(savePromises);
      }

      await handleRemoveCollections();
    } catch (err) {
      toast.error(t('SIDEBAR.FAILED_TO_SAVE_DRAFTS'));
    }
  };

  const handleDiscardAll = () => {
    const allRequestDrafts = [...currentRequestDrafts, ...currentTransientDrafts];
    allRequestDrafts.forEach((draft) => {
      dispatch(deleteRequestDraft({
        collectionUid: draft.collectionUid,
        itemUid: draft.uid
      }));
    });

    // Folder and collection drafts are simply discarded by removing the collection
    handleRemoveCollections();
  };

  const handleSaveTransient = (draft) => {
    dispatch(saveRequest(draft.uid, draft.collectionUid));
  };

  if (allDraftsCount === 0) {
    return null;
  }

  const otherDraftsCount = currentFolderDrafts.length + currentCollectionDrafts.length;

  return (
    <Portal>
      <StyledWrapper>
        <Modal
          size="md"
          title={t('SIDEBAR.REMOVE_COLLECTIONS', { count: activeCollections.length })}
          confirmText={t('SIDEBAR.SAVE_AND_REMOVE')}
          cancelText={t('SIDEBAR.REMOVE_WITHOUT_SAVING')}
          handleCancel={onClose}
          disableEscapeKey={true}
          disableCloseOnOutsideClick={true}
          closeModalFadeTimeout={150}
          hideFooter={true}
        >
          <div className="flex items-center">
            <IconAlertTriangle size={32} strokeWidth={1.5} className="warning-text" />
            <h1 className="ml-2 text-lg font-medium">{t('COMMON.HOLD_ON')}</h1>
          </div>
          <p className="mt-4">
            <Trans i18nKey="COMMON.UNSAVED_CHANGES_IN_ITEMS" count={allDraftsCount} components={{ count: <span className="font-medium" /> }} />
          </p>

          {/* Regular (saved) requests with changes */}
          {currentRequestDrafts.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-medium mb-2">
                {t('COMMON.SAVED_REQUESTS', { count: currentRequestDrafts.length })}
              </p>
              <ul className="ml-2">
                {currentRequestDrafts.slice(0, MAX_UNSAVED_REQUESTS_TO_SHOW).map((item) => {
                  return (
                    <li key={item.uid} className="mt-1 text-xs draft-list-item">
                      • {item.filename || item.name}
                    </li>
                  );
                })}
              </ul>
              {currentRequestDrafts.length > MAX_UNSAVED_REQUESTS_TO_SHOW && (
                <p className="ml-2 mt-1 text-xs draft-list-item">
                  {t('COMMON.MORE_REQUESTS_NOT_SHOWN', { count: currentRequestDrafts.length - MAX_UNSAVED_REQUESTS_TO_SHOW })}
                </p>
              )}
            </div>
          )}

          {/* Other Drafts (Folders / Collections) */}
          {otherDraftsCount > 0 && (
            <div className="mt-4">
              <p className="text-sm font-medium mb-2">
                {t('SIDEBAR.OTHER_CHANGES', { otherDraftsCount })}
              </p>
              <p className="ml-2 text-xs text-muted">
                {t('SIDEBAR.OTHER_DRAFTS_ALSO_SAVED', {
                  types: [
                    currentFolderDrafts.length > 0 && t('COMMON.FOLDER_COUNT', { count: currentFolderDrafts.length }),
                    currentCollectionDrafts.length > 0 && t('COMMON.COLLECTION_COUNT', { count: currentCollectionDrafts.length })
                  ].filter(Boolean)
                })}
              </p>
            </div>
          )}

          {/* Transient (unsaved) requests */}
          {currentTransientDrafts.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-medium mb-2">
                {t('COMMON.TRANSIENT_REQUESTS', { count: currentTransientDrafts.length })}
              </p>
              <p className="text-xs transient-hint mb-3">
                {t('SIDEBAR.THESE_REQUESTS_NEED_TO_BE_SAVED_2')}
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {currentTransientDrafts.map((item) => {
                  return (
                    <div
                      key={item.uid}
                      className="flex items-center justify-between py-2 px-3 transient-item"
                    >
                      <span className="text-sm transient-item-name truncate mr-3">{item.name}</span>
                      <Button
                        color="primary"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSaveTransient(item)}
                        icon={<IconDeviceFloppy size={14} strokeWidth={1.5} />}
                      >
                        {t('COMMON.SAVE')}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-between mt-6">
            <div>
              <Button color="danger" onClick={handleDiscardAll}>
                {t('SIDEBAR.DISCARD_ALL_AND_REMOVE')}
              </Button>
            </div>
            <div>
              <Button className="mr-2" color="secondary" variant="ghost" onClick={onClose}>
                {t('COMMON.CANCEL')}
              </Button>
              <Button
                onClick={handleSaveAll}
                disabled={currentTransientDrafts.length > 0}
                title={currentTransientDrafts.length > 0 ? t('SIDEBAR.PLEASE_SAVE_OR_DISCARD_TRANSIENT_REQUESTS') : ''}
              >
                {allDraftsCount > 1 ? t('SIDEBAR.SAVE_ALL_AND_REMOVE') : t('SIDEBAR.SAVE_AND_REMOVE')}
              </Button>
            </div>
          </div>
        </Modal>
      </StyledWrapper>
    </Portal>
  );
};

export default ConfirmCollectionCloseDrafts;
