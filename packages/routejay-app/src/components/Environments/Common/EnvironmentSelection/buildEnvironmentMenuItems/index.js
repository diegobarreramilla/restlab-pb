import { IconUpload, IconEdit, IconCopy, IconTrash, IconChecks } from '@tabler/icons';
import { SelectAllShortcutHint, DeleteShortcutHint } from '../ShortcutHints';
import i18n from 'src/i18n';

/**
 * @param {Object} params
 * @param {number} [params.selectedCount=1]
 * @param {boolean} params.isAllSelected
 */
const buildEnvironmentMenuItems = ({
  selectedCount = 1,
  isAllSelected,
  onExport,
  onRename,
  onDuplicate,
  onSelectAll,
  onDelete
}) => {
  const items = [
    {
      id: 'export',
      label: i18n.t('ENVIRONMENTS.EXPORT'),
      leftSection: IconUpload,
      onClick: onExport
    },
    { id: 'divider-1', type: 'divider' }
  ];

  if (selectedCount === 1) {
    items.push(
      {
        id: 'rename',
        label: i18n.t('COMMON.RENAME'),
        leftSection: IconEdit,
        onClick: onRename
      },
      {
        id: 'duplicate',
        label: i18n.t('ENVIRONMENTS.DUPLICATE'),
        leftSection: IconCopy,
        onClick: onDuplicate
      },
      { id: 'divider-2', type: 'divider' }
    );
  }

  items.push(
    {
      id: 'select-all',
      label: isAllSelected ? i18n.t('ENVIRONMENTS.UNSELECT_ALL') : i18n.t('ENVIRONMENTS.SELECT_ALL'),
      leftSection: IconChecks,
      shortcut: <SelectAllShortcutHint />,
      onClick: onSelectAll
    },
    { id: 'divider-3', type: 'divider' },
    {
      id: 'delete',
      label: selectedCount > 1 ? i18n.t('ENVIRONMENTS.DELETE_SELECTED', { count: selectedCount }) : i18n.t('COMMON.DELETE'),
      leftSection: IconTrash,
      className: 'delete-item',
      shortcut: <DeleteShortcutHint />,
      onClick: onDelete
    }
  );

  return items;
};

export default buildEnvironmentMenuItems;
