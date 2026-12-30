import React from 'react';
import { IconAppWindow } from '@tabler/icons';
import Button from 'ui/Button';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const EmptyAppState = ({ title, hint, onAddCode }) => {
  const { t } = useTranslation();
  return (
    <StyledWrapper data-testid="empty-app-state">
      <div className="empty-app-inner">
        <IconAppWindow size={32} strokeWidth={1.25} />
        <div className="empty-app-title">{title ?? t('COLLECTION_APPS.NO_APP_YET')}</div>
        {hint ? <div className="empty-app-hint">{hint}</div> : null}
        {onAddCode ? (
          <div className="empty-app-actions">
            <Button
              size="sm"
              variant="filled"
              color="primary"
              onClick={onAddCode}
              data-testid="empty-app-add-code"
            >
              {t('APP.ADD_APP_CODE')}
            </Button>
          </div>
        ) : null}
      </div>
    </StyledWrapper>
  );
};

export default EmptyAppState;
