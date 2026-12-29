import {
  IconArrowBackUp,
  IconArrowForwardUp,
  IconBold,
  IconCode,
  IconItalic,
  IconLink,
  IconList,
  IconListCheck,
  IconListNumbers,
  IconQuote,
  IconSourceCode,
  IconStrikethrough,
  IconTable
} from '@tabler/icons';
import i18n from 'src/i18n';

export const HEADING_OPTIONS = [
  { id: 'normal', labelKey: 'RICH_TEXT_EDITOR.NORMAL', level: 0 },
  { id: 'h1', labelKey: 'RICH_TEXT_EDITOR.HEADING_1', level: 1 },
  { id: 'h2', labelKey: 'RICH_TEXT_EDITOR.HEADING_2', level: 2 },
  { id: 'h3', labelKey: 'RICH_TEXT_EDITOR.HEADING_3', level: 3 },
  { id: 'h4', labelKey: 'RICH_TEXT_EDITOR.HEADING_4', level: 4 },
  { id: 'h5', labelKey: 'RICH_TEXT_EDITOR.HEADING_5', level: 5 },
  { id: 'h6', labelKey: 'RICH_TEXT_EDITOR.HEADING_6', level: 6 }
];

export const buildToolbarActions = (onLinkClick) => [
  {
    id: 'bold',
    tooltip: i18n.t('RICH_TEXT_EDITOR.BOLD'),
    Icon: IconBold,
    run: (editor) => editor.chain().focus().toggleBold().run(),
    isActive: (editor) => editor.isActive('bold'),
    canRun: (editor) => editor.can().chain().focus().toggleBold().run()
  },
  {
    id: 'italic',
    tooltip: i18n.t('RICH_TEXT_EDITOR.ITALIC'),
    Icon: IconItalic,
    run: (editor) => editor.chain().focus().toggleItalic().run(),
    isActive: (editor) => editor.isActive('italic'),
    canRun: (editor) => editor.can().chain().focus().toggleItalic().run()
  },
  {
    id: 'strike',
    tooltip: i18n.t('RICH_TEXT_EDITOR.STRIKETHROUGH'),
    Icon: IconStrikethrough,
    run: (editor) => editor.chain().focus().toggleStrike().run(),
    isActive: (editor) => editor.isActive('strike'),
    canRun: (editor) => editor.can().chain().focus().toggleStrike().run()
  },
  {
    id: 'link',
    tooltip: i18n.t('RICH_TEXT_EDITOR.LINK'),
    Icon: IconLink,
    run: (editor) => onLinkClick(editor),
    isActive: (editor) => editor.isActive('link'),
    canRun: (editor) =>
      !editor.isActive('code') && !editor.isActive('codeBlock')
  },
  {
    id: 'bulletList',
    tooltip: i18n.t('RICH_TEXT_EDITOR.BULLET_LIST'),
    Icon: IconList,
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
    isActive: (editor) => editor.isActive('bulletList'),
    canRun: (editor) => editor.can().chain().focus().toggleBulletList().run()
  },
  {
    id: 'orderedList',
    tooltip: i18n.t('RICH_TEXT_EDITOR.NUMBERED_LIST'),
    Icon: IconListNumbers,
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
    isActive: (editor) => editor.isActive('orderedList'),
    canRun: (editor) => editor.can().chain().focus().toggleOrderedList().run()
  },
  {
    id: 'taskList',
    tooltip: i18n.t('RICH_TEXT_EDITOR.TASK_LIST'),
    Icon: IconListCheck,
    run: (editor) => editor.chain().focus().toggleTaskList().run(),
    isActive: (editor) => editor.isActive('taskList'),
    canRun: (editor) => editor.can().chain().focus().toggleTaskList().run()
  },
  {
    id: 'table',
    tooltip: i18n.t('RICH_TEXT_EDITOR.TABLE'),
    Icon: IconTable,
    run: (editor) => {
      const inserted = editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      if (!inserted) return;

      const { doc } = editor.state;
      if (doc.lastChild?.type.name === 'table') {
        editor.chain().insertContentAt(doc.content.size, { type: 'paragraph' }).run();
      }
    },
    isActive: (editor) => editor.isActive('table'),
    canRun: (editor) =>
      !editor.isActive('table')
      && !editor.isActive('codeBlock')
      && editor.can().chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
  },
  {
    id: 'code',
    tooltip: i18n.t('RICH_TEXT_EDITOR.INLINE_CODE'),
    Icon: IconCode,
    run: (editor) => editor.chain().focus().toggleCode().run(),
    isActive: (editor) => editor.isActive('code'),
    canRun: (editor) =>
      !editor.isActive('code')
      && !editor.isActive('codeBlock')
      && editor.can().chain().focus().toggleCode().run()
  },
  {
    id: 'codeBlock',
    tooltip: i18n.t('RICH_TEXT_EDITOR.CODE_BLOCK'),
    Icon: IconSourceCode,
    run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
    isActive: (editor) => editor.isActive('codeBlock'),
    canRun: (editor) =>
      !editor.isActive('codeBlock') && editor.can().chain().focus().toggleCodeBlock().run()
  },
  {
    id: 'blockquote',
    tooltip: i18n.t('RICH_TEXT_EDITOR.QUOTE'),
    Icon: IconQuote,
    run: (editor) => {
      if (editor.isActive('blockquote')) {
        editor.commands.unsetBlockquote();
      } else {
        editor.chain()
          .unsetBlockquote() // unwrap any existing blockquotes to prevent nesting
          .setBlockquote()
          .command(({ tr }) => {
            // Only merge the blockquote we just created/extended with an
            // immediately adjacent one — not every adjacent pair in the doc.
            // `tr.selection` (unlike the chain's original `state.selection`)
            // stays mapped through the unsetBlockquote/setBlockquote steps
            // already applied earlier in this same chain.
            const findBlockquoteStart = ($pos) => {
              for (let depth = $pos.depth; depth >= 0; depth--) {
                if ($pos.node(depth).type.name === 'blockquote') {
                  return $pos.before(depth);
                }
              }
              return null;
            };

            const start = findBlockquoteStart(tr.selection.$from);
            if (start === null) return true;

            if (tr.doc.resolve(start).nodeBefore?.type.name === 'blockquote') {
              tr.join(start);
            }

            const mergedStart = findBlockquoteStart(tr.selection.$from);
            if (mergedStart === null) return true;

            const $mergedStart = tr.doc.resolve(mergedStart);
            const end = mergedStart + ($mergedStart.nodeAfter?.nodeSize ?? 0);

            if (tr.doc.resolve(end).nodeAfter?.type.name === 'blockquote') {
              tr.join(end);
            }

            return true;
          })
          .run();
      }
      editor.commands.focus();
    },
    isActive: (editor) => editor.isActive('blockquote'),
    canRun: (editor) =>
      !editor.isActive('codeBlock')
      && (editor.can().unsetBlockquote() || editor.can().setBlockquote())
  },
  {
    id: 'undo',
    tooltip: i18n.t('RICH_TEXT_EDITOR.UNDO'),
    Icon: IconArrowBackUp,
    run: (editor) => editor.chain().focus().undo().run(),
    canRun: (editor) => editor.can().chain().focus().undo().run()
  },
  {
    id: 'redo',
    tooltip: i18n.t('RICH_TEXT_EDITOR.REDO'),
    Icon: IconArrowForwardUp,
    run: (editor) => editor.chain().focus().redo().run(),
    canRun: (editor) => editor.can().chain().focus().redo().run()
  }
];
