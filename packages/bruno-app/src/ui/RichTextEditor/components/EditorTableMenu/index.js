import React, { useMemo } from 'react';
import { useEditorState } from '@tiptap/react';
import {
  IconCaretDown,
  IconColumnInsertLeft,
  IconColumnInsertRight,
  IconRowInsertBottom,
  IconRowInsertTop,
  IconTableOptions,
  IconTrash
} from '@tabler/icons';
import MenuDropdown from 'ui/MenuDropdown';
import { EDITOR_MENU_DROPDOWN_PROPS } from '../../utils/editorToolbarUi';
import { useTranslation } from 'react-i18next';

const TABLE_MENU_GROUPS = [
  {
    nameKey: 'RICH_TEXT_EDITOR.TABLE',
    options: [
      {
        id: 'deleteTable',
        labelKey: 'RICH_TEXT_EDITOR.DELETE_TABLE',
        Icon: IconTrash,
        run: (editor) => editor.chain().focus().deleteTable().run(),
        canRun: (editor) => editor.can().chain().focus().deleteTable().run()
      }
    ]
  },
  {
    nameKey: 'RICH_TEXT_EDITOR.ROWS',
    options: [
      {
        id: 'addRowBefore',
        labelKey: 'RICH_TEXT_EDITOR.ADD_ROW_ABOVE',
        Icon: IconRowInsertTop,
        run: (editor) => editor.chain().focus().addRowBefore().run(),
        canRun: (editor) => editor.can().chain().focus().addRowBefore().run()
      },
      {
        id: 'addRowAfter',
        labelKey: 'RICH_TEXT_EDITOR.ADD_ROW_BELOW',
        Icon: IconRowInsertBottom,
        run: (editor) => editor.chain().focus().addRowAfter().run(),
        canRun: (editor) => editor.can().chain().focus().addRowAfter().run()
      },
      {
        id: 'deleteRow',
        labelKey: 'RICH_TEXT_EDITOR.DELETE_ROW',
        Icon: IconTrash,
        run: (editor) => editor.chain().focus().deleteRow().run(),
        canRun: (editor) => editor.can().chain().focus().deleteRow().run()
      }
    ]
  },
  {
    nameKey: 'RICH_TEXT_EDITOR.COLUMNS',
    options: [
      {
        id: 'addColumnBefore',
        labelKey: 'RICH_TEXT_EDITOR.ADD_COLUMN_LEFT',
        Icon: IconColumnInsertLeft,
        run: (editor) => editor.chain().focus().addColumnBefore().run(),
        canRun: (editor) => editor.can().chain().focus().addColumnBefore().run()
      },
      {
        id: 'addColumnAfter',
        labelKey: 'RICH_TEXT_EDITOR.ADD_COLUMN_RIGHT',
        Icon: IconColumnInsertRight,
        run: (editor) => editor.chain().focus().addColumnAfter().run(),
        canRun: (editor) => editor.can().chain().focus().addColumnAfter().run()
      },
      {
        id: 'deleteColumn',
        labelKey: 'RICH_TEXT_EDITOR.DELETE_COLUMN',
        Icon: IconTrash,
        run: (editor) => editor.chain().focus().deleteColumn().run(),
        canRun: (editor) => editor.can().chain().focus().deleteColumn().run()
      }
    ]
  }
];

const EditorTableMenu = ({ editor }) => {
  const { t } = useTranslation();
  useEditorState({
    editor,
    selector: (ctx) => ctx.transactionNumber
  });

  const isInTable = editor ? editor.isActive('table') : false;

  const disabledById = useMemo(() => {
    if (!editor || !isInTable) return {};
    const disabled = {};
    TABLE_MENU_GROUPS.forEach((group) => {
      group.options.forEach((option) => {
        disabled[option.id] = !option.canRun(editor);
      });
    });
    return disabled;
  }, [editor, isInTable, editor?.state]);

  if (!editor || !isInTable) {
    return null;
  }

  const menuItems = TABLE_MENU_GROUPS.map((group) => ({
    name: t(group.nameKey),
    options: group.options.map((option) => ({
      id: option.id,
      label: t(option.labelKey),
      leftSection: option.Icon,
      disabled: disabledById[option.id],
      onClick: () => option.run(editor)
    }))
  }));

  return (
    <MenuDropdown
      items={menuItems}
      placement="bottom-start"
      className="editor-table-menu"
      showTickMark={false}
      groupStyle="select"
      {...EDITOR_MENU_DROPDOWN_PROPS}
    >
      <button
        type="button"
        className="heading-dropdown-trigger is-active"
        aria-label={t('RICH_TEXT_EDITOR.TABLE_OPTIONS')}
        data-testid="toolbar-table-menu"
      >
        <IconTableOptions size={16} strokeWidth={1.5} />
        <span>{t('RICH_TEXT_EDITOR.TABLE')}</span>
        <IconCaretDown size={14} strokeWidth={1.5} fill="currentColor" />
      </button>
    </MenuDropdown>
  );
};

export default EditorTableMenu;
