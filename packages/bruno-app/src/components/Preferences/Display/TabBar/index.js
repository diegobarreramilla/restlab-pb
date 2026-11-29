import React from 'react';
import get from 'lodash/get';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { savePreferences } from 'providers/ReduxStore/slices/app';
import { CheckboxSetting } from '../../SettingsLayout';

const TabBar = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const preferences = useSelector((state) => state.app.preferences);
  const showTabBar = get(preferences, 'layout.showTabBar', true) !== false;

  const handleChange = (event) => {
    dispatch(savePreferences({
      ...preferences,
      layout: {
        ...get(preferences, 'layout', {}),
        showTabBar: event.target.checked
      }
    }));
  };

  return (
    <CheckboxSetting
      id="showTabBar"
      name="showTabBar"
      label={t('PREFERENCES.SHOW_TAB_BAR')}
      description={t('PREFERENCES.SHOW_TAB_BAR_DESCRIPTION')}
      data-testid="display-show-tab-bar"
      checked={showTabBar}
      onChange={handleChange}
    />
  );
};

export default TabBar;
