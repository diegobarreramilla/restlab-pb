import React from 'react';
import { IconAlertCircle } from '@tabler/icons';
import ToolHint from 'components/ToolHint';
import useTooltipId from 'hooks/useTooltipId';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const ResponseErrorsIcon = ({ count, onClick }) => {
  const { t } = useTranslation();
  const toolhintId = useTooltipId('response-errors-icon');

  return (
    <>
      <StyledWrapper
        type="button"
        id={toolhintId}
        data-testid="response-errors-icon"
        onClick={onClick}
        aria-label={t('RESPONSE_PANE.SHOW_ERROR_COUNT', { count })}
      >
        <IconAlertCircle size={16} strokeWidth={1.5} />
        <sup className="font-medium" data-testid="response-errors-icon-count">{count}</sup>
      </StyledWrapper>
      <ToolHint toolhintId={toolhintId} text={t('RESPONSE_PANE.SHOW_ERRORS', { count })} place="bottom" />
    </>
  );
};

export default ResponseErrorsIcon;
