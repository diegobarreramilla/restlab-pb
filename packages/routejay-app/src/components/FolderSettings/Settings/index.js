import React from 'react';
import { IconTag } from '@tabler/icons';
import Tags from './Tags/index';
import { useTranslation } from 'react-i18next';

const Settings = ({ folder, collection }) => {
  const { t } = useTranslation();
  return (
    <div className="h-full w-full">
      <div className="text-xs mb-4 text-muted">{t('FOLDER_SETTINGS.CONFIGURE_SETTINGS_FOR_THIS_FOLDER')}</div>
      <div className="routejay-form">
        <div className="mb-6">
          <h3 className="text-xs font-medium flex items-center gap-1 mb-4">
            <IconTag size={16} />
            {t('COMMON.TAGS')}
          </h3>
          <Tags folder={folder} collection={collection} />
        </div>
      </div>
    </div>
  );
};

export default Settings;
