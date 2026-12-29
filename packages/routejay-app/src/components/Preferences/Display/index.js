import React from 'react';
import Font from './Font/index';
import Zoom from './Zoom/index';
import TabBar from './TabBar';
import Language from './Language';
import { useTranslation } from 'react-i18next';

const Display = ({ close }) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="section-header">{t('PREFERENCES.DISPLAY')}</div>
      <div className="flex flex-col mb-2 gap-10 w-full">
        <div className="w-fit flex flex-col gap-2">
          <Font close={close} />
        </div>
        <div className="w-full flex flex-col gap-2">
          <Zoom />
        </div>
        <div className="w-fit flex flex-col gap-2">
          <Language />
        </div>
        <div className="w-full flex flex-col gap-2">
          <TabBar />
        </div>
      </div>
    </div>
  );
};

export default Display;
