import React from 'react';
import { IconCheck, IconCopy } from '@tabler/icons';
import useCopyToClipboard from 'hooks/useCopyToClipboard';
import ActionIcon from 'ui/ActionIcon';
import { useTranslation } from 'react-i18next';

const CopyErrorButton = ({ error, tooltipId }) => {
  const { t } = useTranslation();
  const { copied, copyToClipboard } = useCopyToClipboard(1500);

  return (
    <ActionIcon
      aria-label={t('RESPONSE_PANE.COPY_ERROR')}
      data-tooltip-id={tooltipId}
      data-tooltip-content={t('MESSAGES.COPY_ERROR')}
      data-testid="response-errors-copy"
      onClick={() => copyToClipboard(error.clipboardText)}
    >
      {copied ? <IconCheck size={16} strokeWidth={1.5} /> : <IconCopy size={16} strokeWidth={1.5} />}
    </ActionIcon>
  );
};

export default CopyErrorButton;
