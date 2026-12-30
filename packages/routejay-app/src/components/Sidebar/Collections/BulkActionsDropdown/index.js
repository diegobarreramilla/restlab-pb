import React, { useMemo, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { createSelector } from '@reduxjs/toolkit';
import MenuDropdown from 'ui/MenuDropdown';
import { cursorAnchorStyle } from 'utils/common/cursorAnchor';
import { IconX, IconFoldDown, IconFoldUp, IconTrash } from '@tabler/icons';
import { collapseCollection, collapseItem, expandCollection, expandItem, clearSidebarSelection } from 'providers/ReduxStore/slices/collections';
import toast from 'react-hot-toast';
import { getBulkActionsSelection, isSelectionEntryCollapsed } from 'utils/collections/index';
import { mountCollection } from 'providers/ReduxStore/slices/collections/actions';
import { useTranslation } from 'react-i18next';

const selectBulkActionsSelection = createSelector(
  [
    (state) => state.collections.collections,
    (state) => state.workspaces.workspaces,
    (state) => state.collections.selectedSidebarUids
  ],
  (collections, workspaces, selectedUids) =>
    getBulkActionsSelection({ collections, workspaces, selectedUids })
);
const BulkActionsDropdown = ({ visible, onClose, position, onRequestRemoveCollections, onRequestDeleteItems }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  const {
    effectiveSelection,
    isPureCollectionSelection,
    canDelete,
    collapsibleEntries,
    canCollapse,
    allCollapsed
  } = useSelector(selectBulkActionsSelection);

  const clearAndClose = useCallback(() => {
    dispatch(clearSidebarSelection());
    onClose();
  }, [dispatch, onClose]);

  const closeCollections = useCallback((list) => {
    onRequestRemoveCollections(list.map((entry) => entry.uid));
    onClose();
  }, [onRequestRemoveCollections, onClose]);

  /**
   * Toggles the collapse/expand state for a given list of entries (collections, folders, or requests).
   * It ensures that any collections which are about to be expanded are first mounted in the Redux store.
   *
   * @param {Array} entries - The list of entries to toggle. Can be wrapper objects (for selected items) or raw collection objects (for unselected collections).
   * @param {boolean} isTargetCollapsed - The target state: true to collapse, false to expand.
   */
  const toggleCollections = useCallback(async (entries, isTargetCollapsed) => {
    try {
      if (!isTargetCollapsed) {
        const collectionsToMount = entries.filter((entry) => {
          return entry.type === 'collection' && entry.collection.mountStatus !== 'mounted' && entry.collection.mountStatus !== 'mounting';
        });

        await Promise.all(
          collectionsToMount.map((entry) => {
            return dispatch(mountCollection({
              collectionUid: entry.collection.uid,
              collectionPathname: entry.collection.pathname,
              routejayConfig: entry.collection.routejayConfig
            }));
          })
        );
      }

      entries.forEach((entry) => {
        if (isSelectionEntryCollapsed(entry) === isTargetCollapsed) return;

        if (entry.type === 'collection') {
          dispatch(isTargetCollapsed ? collapseCollection(entry.uid) : expandCollection(entry.uid));
        } else {
          dispatch(
            isTargetCollapsed
              ? collapseItem({ collectionUid: entry.collectionUid, itemUid: entry.uid })
              : expandItem({ collectionUid: entry.collectionUid, itemUid: entry.uid })
          );
        }
      });
      clearAndClose();
    } catch (err) {
      toast.error(t('SIDEBAR.AN_ERROR_OCCURRED_WHILE_TOGGLING_COLLECTIONS'));
    }
  }, [dispatch, clearAndClose, t]);

  const CollapseIcon = allCollapsed ? IconFoldUp : IconFoldDown;
  const collapseLabel = allCollapsed ? t('SIDEBAR.EXPAND_SELECTED') : t('SIDEBAR.COLLAPSE_SELECTED');

  const menuItems = useMemo(() => {
    if (isPureCollectionSelection) {
      const items = [
        {
          id: 'remove',
          label: t('SIDEBAR.REMOVE_SELECTED'),
          leftSection: IconX,
          onClick: () => closeCollections(effectiveSelection)
        },
        {
          id: 'collapse',
          label: collapseLabel,
          leftSection: CollapseIcon,
          onClick: () => toggleCollections(collapsibleEntries, !allCollapsed)
        }
      ];

      return items;
    }

    const items = [];
    if (canCollapse) {
      items.push({
        id: 'collapse',
        label: collapseLabel,
        leftSection: CollapseIcon,
        onClick: () => toggleCollections(collapsibleEntries, !allCollapsed)
      });
    }
    if (canDelete) {
      items.push({
        id: 'delete',
        label: t('COMMON.DELETE'),
        leftSection: IconTrash,
        className: 'delete-item',
        onClick: () => {
          onRequestDeleteItems(effectiveSelection);
          onClose();
        }
      });
    }

    return items;
  }, [
    isPureCollectionSelection,
    canCollapse,
    canDelete,
    collapseLabel,
    CollapseIcon,
    closeCollections,
    effectiveSelection,
    toggleCollections,
    collapsibleEntries,
    allCollapsed,
    onRequestDeleteItems,
    onClose, t]);

  return (
    <MenuDropdown
      items={menuItems}
      placement="right-start"
      opened={visible}
      onChange={(isOpen) => !isOpen && onClose()}
      appendTo={document.body}
    >
      <div style={cursorAnchorStyle(position)} />
    </MenuDropdown>
  );
};

export default BulkActionsDropdown;
