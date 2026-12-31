import React from 'react';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import Modal from 'components/Modal';
import { deleteItem, closeTabs, saveRequest } from 'providers/ReduxStore/slices/collections/actions';
import { clearSidebarSelection, deleteResponseExample } from 'providers/ReduxStore/slices/collections';
import { recursivelyGetAllItemUids, isItemAFolder, isItemARequest } from 'utils/collections/index';
import { formatIpcError } from 'utils/common/error';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const DeleteCollectionItems = ({ entries, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  if (!entries.length) {
    return null;
  }

  let folderCount = 0;
  let requestCount = 0;
  let appCount = 0;
  let exampleCount = 0;

  for (const entry of entries) {
    if (entry.type === 'example') exampleCount++;
    else if (isItemAFolder(entry.item)) folderCount++;
    else if (isItemARequest(entry.item)) requestCount++;
    else if (entry.item.type === 'app') appCount++;
  }

  const types = [
    folderCount > 0 && t('COMMON.FOLDER_COUNT', { count: folderCount }),
    requestCount > 0 && t('COMMON.REQUEST_COUNT', { count: requestCount }),
    appCount > 0 && t('COMMON.APP_COUNT', { count: appCount }),
    exampleCount > 0 && t('COMMON.EXAMPLE_COUNT', { count: exampleCount })
  ].filter(Boolean);

  const getTitle = () => {
    if (types.length > 1) {
      return t('SIDEBAR.DELETE_ITEMS');
    } else if (folderCount > 0) {
      return t('SIDEBAR.DELETE_FOLDERS', { count: folderCount });
    } else if (appCount > 0) {
      return t('SIDEBAR.DELETE_APPS', { count: appCount });
    } else if (exampleCount > 0) {
      return t('SIDEBAR.DELETE_EXAMPLES', { count: exampleCount });
    }
    return t('SIDEBAR.DELETE_REQUESTS', { count: requestCount });
  };

  const title = getTitle();

  const onConfirm = async () => {
    const parentItemsToSave = new Map(); // itemUid -> collectionUid

    for (const entry of entries) {
      try {
        if (entry.type === 'example') {
          dispatch(deleteResponseExample({ itemUid: entry.item.uid, collectionUid: entry.collectionUid, exampleUid: entry.uid }));
          dispatch(closeTabs({ tabUids: [entry.uid] }));
          parentItemsToSave.set(entry.item.uid, entry.collectionUid);
          continue;
        }

        await dispatch(deleteItem(entry.uid, entry.collectionUid));
        const tabUids = isItemAFolder(entry.item)
          ? [...recursivelyGetAllItemUids(entry.item.items), entry.uid]
          : [entry.uid];
        dispatch(closeTabs({ tabUids }));
      } catch (error) {
        console.error(`Error deleting item ${entry.uid}`, error);
        toast.error(formatIpcError(error) || t('SIDEBAR.ERROR_DELETING_ITEM', { name: entry.item?.name || t('SIDEBAR.ITEM') }));
      }
    }

    for (const [itemUid, collectionUid] of parentItemsToSave) {
      try {
        await dispatch(saveRequest(itemUid, collectionUid, true));
      } catch (error) {
        console.error(`Error saving request ${itemUid} after deleting examples`, error);
      }
    }

    dispatch(clearSidebarSelection());
    onClose();
  };

  return (
    <Modal
      size="md"
      title={title}
      confirmText={t('COMMON.DELETE')}
      confirmButtonColor="danger"
      handleConfirm={onConfirm}
      handleCancel={onClose}
      dataTestId="delete-collection-item-modal"
    >
      {entries.length === 1 ? (
        <Trans
          i18nKey="SIDEBAR.DELETE_ONE_CONFIRM"
          values={{ name: entries[0].type === 'example' ? entries[0].example.name : entries[0].item.name }}
          components={{ name: <span className="font-medium" /> }}
        />
      ) : t('SIDEBAR.DELETE_MANY_CONFIRM', { types })}
    </Modal>
  );
};

export default DeleteCollectionItems;
