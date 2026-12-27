import { IconBox, IconServer, IconCopy, IconEdit, IconFolder, IconX, IconTrash } from '@tabler/icons';
import { getRevealInFolderLabel } from 'utils/common/platform';
import i18n from 'src/i18n';

const API_SPEC_MENU = [
  { id: 'generate-collection', leftSection: IconBox, labelKey: 'SIDEBAR.GENERATE_COLLECTION' },
  { id: 'generate-mock-server', leftSection: IconServer, labelKey: 'SIDEBAR.GENERATE_MOCK_SERVER' },
  { id: 'clone', leftSection: IconCopy, labelKey: 'SIDEBAR.CLONE' },
  { id: 'rename', leftSection: IconEdit, labelKey: 'COMMON.RENAME' },
  { id: 'reveal', leftSection: IconFolder, label: getRevealInFolderLabel() },
  { id: 'divider-1', type: 'divider' },
  { id: 'remove', leftSection: IconX, labelKey: 'SIDEBAR.REMOVE_FROM_WORKSPACE' },
  { id: 'delete', leftSection: IconTrash, labelKey: 'COMMON.DELETE', className: 'delete-item' }
];

export const getApiSpecMenuItems = ({ handlers }) =>
  API_SPEC_MENU.map(({ labelKey, ...item }) => {
    if (item.type === 'divider') return item;
    // Labels are translated when the menu is built, so they follow the current language
    return { ...item, label: labelKey ? i18n.t(labelKey) : item.label, onClick: handlers[item.id] };
  });
