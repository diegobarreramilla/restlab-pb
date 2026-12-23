import React, { memo, Fragment } from 'react';
import { useTranslation } from 'react-i18next';

const CollectionVersionInfo = ({ name, version, folderCount = 0, requestCount = 0, environmentCount = 0 }) => {
  const { t } = useTranslation();

  return (
    <div className="version-info" data-testid="version-info">
      <div className="version-line">
        <span className="collection-name" data-testid="collection-name">{name}</span>
        <span className={`version-value ${version ? '' : 'unset'}`} data-testid="version-value">{t('SIDEBAR.VERSION_VALUE', { version: version || t('SIDEBAR.NOT_SET') })}</span>
      </div>
      <p className="version-summary" data-testid="version-summary">
        <span>{t('SIDEBAR.FOLDER_COUNT_TITLE', { count: folderCount })}</span>
        <span className="version-dot" aria-hidden="true" />
        <span>{t('COMMON.REQUEST_COUNT', { count: requestCount })}</span>
        {environmentCount === 0 ? (
          <Fragment>
            <span className="version-dot" aria-hidden="true" />
            <span>{t('SIDEBAR.N0_ENVIRONMENTS')}</span>
          </Fragment>
        ) : null}
      </p>
    </div>
  );
};

export default memo(CollectionVersionInfo);
