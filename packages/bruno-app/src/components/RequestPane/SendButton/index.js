import React from 'react';
import Button from 'ui/Button';
import useKeybindingDisplayText from 'hooks/useKeybindingDisplayText';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const SendButton = ({ isLoading = false, disabled = false, onSend, onCancel, testId = 'send-request-btn' }) => {
  const { t } = useTranslation();
  const shortcut = useKeybindingDisplayText()('sendRequest').replace(/Enter$/, '↵');
  return (
    <StyledWrapper className="ml-2">
      <Button
        size="sm"
        disabled={disabled}
        variant={isLoading ? 'outline' : 'filled'}
        color="primary"
        data-testid={testId}
        data-action={isLoading ? 'cancel' : 'send'}
        onClick={isLoading ? onCancel : onSend}
      >
        {isLoading ? t('COMMON.CANCEL') : t('REQUEST_PANE.SEND_2')}
        {!isLoading && shortcut && <span className="send-shortcut" aria-hidden="true">{shortcut}</span>}
      </Button>
    </StyledWrapper>
  );
};

export default SendButton;
