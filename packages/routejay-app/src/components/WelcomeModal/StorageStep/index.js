import React from 'react';
import StyledWrapper from './StyledWrapper';
import { APP_NAME } from 'utils/branding';
import { useTranslation } from 'react-i18next';

const StorageStep = ({ collectionLocation, onBrowse }) => {
  const { t } = useTranslation();
  return (
    <StyledWrapper className="step-body">
      <div className="step-label">{t('WELCOME.STORAGE')}</div>
      <div className="step-title">{t('WELCOME.WHERE_SHOULD_WE_STORE_YOUR_COLLECTIONS')}</div>
      <div className="step-description">
        {t('WELCOME.SAVES_COLLECTIONS_AS_PLAIN_FILES_ON', { APP_NAME })}
      </div>

      <div className="location-input-group">
        <div
          className="location-path-display"
          onClick={onBrowse}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onBrowse();
            }
          }}
          role="button"
          tabIndex={0}
        >
          {collectionLocation ? (
            <span className="path-text">{collectionLocation}</span>
          ) : (
            <span className="path-text path-placeholder">{t('WELCOME.CLICK_TO_CHOOSE_A_FOLDER')}</span>
          )}
          <span className="browse-label">{t('COMMON.BROWSE')}</span>
        </div>
      </div>
      <div className="location-hint">
        {t('WELCOME.EACH_COLLECTION_AND_WORKSPACE_GETS_ITS')}
      </div>
    </StyledWrapper>
  );
};

export default StorageStep;
