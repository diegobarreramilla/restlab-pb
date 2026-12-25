import { useDragLayer } from 'react-dnd';
import {
  IconFile,
  IconFolder,
  IconBook
} from '@tabler/icons';
import StyledWrapper from './StyledWrapper';
import i18n from 'src/i18n';

function getItemStyles({ x, y }) {
  if (Number.isNaN(x) || Number.isNaN(y)) return { display: 'none' };
  const transform = `translate(${x}px, ${y}px)`;

  return {
    position: 'fixed',
    pointerEvents: 'none',
    top: 0,
    transform,
    WebkitTransform: transform,
    zIndex: 100
  };
}

// Builds the "N folders, M requests and K apps"-style summary for a multi-item drag.
function getMultiDragLabel(multiSelectedItems) {
  const itemsCount = multiSelectedItems.reduce(
    (acc, i) => {
      if (i.type === 'folder') {
        acc.folder++;
      } else if (i.type === 'app') {
        acc.app++;
      } else if (i.type && i.type.includes('request')) {
        acc.request++;
      } else if (!i.type || i.type === 'collection') {
        acc.collection++;
      }
      return acc;
    },
    { folder: 0, app: 0, request: 0, collection: 0 }
  );

  const countKeys = { collection: 'COMMON.COLLECTION_COUNT', folder: 'COMMON.FOLDER_COUNT', app: 'COMMON.APP_COUNT', request: 'COMMON.REQUEST_COUNT' };
  const parts = Object.entries(countKeys)
    .filter(([kind]) => itemsCount[kind] > 0)
    .map(([kind, key]) => i18n.t(key, { count: itemsCount[kind] }));

  if (parts.length === 0) return i18n.t('COMMON.ITEM_COUNT', { count: multiSelectedItems.length });
  return i18n.t('COMMON.LIST', { items: parts });
}

function getSingleDragIcon(itemType, itemData) {
  if (itemType === 'collection' || (!itemData.type && itemData.pathname)) return IconBook;
  if (itemData.type === 'folder') return IconFolder;
  if (itemData.type === 'app') return IconFile;
  return IconFile;
}

export const CollectionItemDragPreview = () => {
  const {
    item,
    itemType,
    isDragging,
    clientOffset
  } = useDragLayer((monitor) => ({
    item: monitor.getItem(),
    itemType: monitor.getItemType(),
    isDragging: monitor.isDragging(),
    clientOffset: monitor.getClientOffset()
  }));

  if (!isDragging) return null;
  if (!item) return null;

  const validTypes = ['collection', 'collection-item'];
  if (!validTypes.includes(itemType)) return null;

  const { x, y } = clientOffset || {};
  const multiCount = item.multiSelectedItems?.length;

  let label = item.name;
  let Icon = IconFile;

  if (multiCount > 1) {
    label = getMultiDragLabel(item.multiSelectedItems);
    Icon = null;
  } else {
    // A drag payload for exactly one multi-selected item still carries multiSelectedItems —
    // resolve the label/icon from that entry rather than the (possibly stale) top-level item.
    const currentItemData = multiCount === 1 ? item.multiSelectedItems[0] : item;
    const currentItemType = multiCount === 1 && currentItemData.type ? currentItemData.type : itemType;
    label = currentItemData.name;
    Icon = getSingleDragIcon(currentItemType, currentItemData);
  }

  return (
    <StyledWrapper>
      <div style={getItemStyles({ x, y })} className="p-2">
        <div className="flex items-center gap-2 border rounded-md px-2 py-1 drag-preview">
          {Icon && <Icon size={16} />}
          {label}
        </div>
      </div>
    </StyledWrapper>
  );
};
