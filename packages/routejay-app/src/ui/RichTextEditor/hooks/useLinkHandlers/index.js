import { useCallback } from 'react';
import toast from 'react-hot-toast';
import { isSafeUrl } from 'utils/url/index';
import { useTranslation } from 'react-i18next';

const useLinkHandlers = (editor) => {
  const { t } = useTranslation();
  const handleLinkSubmit = useCallback(({ text, url }) => {
    if (!editor) return;

    const trimmedUrl = url.trim();

    if (!isSafeUrl(trimmedUrl)) {
      toast.error(t('RICH_TEXT_EDITOR.THIS_LINK_ISN_T_ALLOWED'));
      return;
    }

    const chain = editor.chain().focus();
    if (editor.isActive('link')) {
      chain.extendMarkRange('link');
    }

    chain
      .insertContent({
        type: 'text',
        text: text || trimmedUrl,
        marks: [{ type: 'link', attrs: { href: trimmedUrl } }]
      })
      .run();
  }, [editor]);

  const handleUnlink = useCallback(() => {
    if (!editor) return;
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
  }, [editor]);

  return { handleLinkSubmit, handleUnlink };
};

export default useLinkHandlers;
