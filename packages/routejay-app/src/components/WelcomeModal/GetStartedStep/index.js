import React from 'react';
import { IconPlus, IconDownload, IconFileImport, IconSend } from '@tabler/icons';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const GetStartedStep = ({ onCreateCollection, onImportCollection, onOpenCollection, onStartRequest }) => {
  const { t } = useTranslation();
  return (
    <StyledWrapper className="step-body">
      <div className="step-label">{t('WELCOME.YOUR_FIRST_COLLECTION')}</div>
      <div className="step-title">{t('WELCOME.YOU_RE_ALL_SET_WHAT_S')}</div>
      <div className="step-description">
        {t('WELCOME.CREATE_A_NEW_COLLECTION_TO_START')}
      </div>

      <div className="primary-actions">
        <button className="primary-action-card" onClick={onCreateCollection}>
          <div className="card-icon">
            <IconPlus size={20} stroke={1.5} />
          </div>
          <div className="card-title">{t('COMMON.CREATE_COLLECTION')}</div>
          <div className="card-desc">{t('WELCOME.START_FRESH_WITH_A_NEW_API')}</div>
        </button>

        <button className="primary-action-card" onClick={onImportCollection}>
          <div className="card-icon">
            <IconDownload size={20} stroke={1.5} />
          </div>
          <div className="card-title">{t('COMMON.IMPORT_COLLECTION')}</div>
          <div className="card-desc">{t('WELCOME.BRING_IN_POSTMAN_OPENAPI_SWAGGER_OR')}</div>
        </button>
      </div>

      <div className="secondary-actions">
        <button className="secondary-action" onClick={onOpenCollection}>
          <span className="secondary-icon">
            <IconFileImport size={16} stroke={1.5} />
          </span>
          <div>
            <div className="secondary-label">{t('WELCOME.OPEN_EXISTING_COLLECTION')}</div>
            <div className="secondary-desc">{t('WELCOME.OPEN_A_COLLECTION_FROM_YOUR_FILESYSTEM')}</div>
          </div>
        </button>
        <button className="secondary-action" onClick={onStartRequest}>
          <span className="secondary-icon">
            <IconSend size={16} stroke={1.5} />
          </span>
          <div>
            <div className="secondary-label">{t('WELCOME.GET_STARTED_WITH_A_REQUEST')}</div>
            <div className="secondary-desc">{t('WELCOME.JUMP_RIGHT_IN_WITH_A_NEW')}</div>
          </div>
        </button>
      </div>
    </StyledWrapper>
  );
};

export default GetStartedStep;
