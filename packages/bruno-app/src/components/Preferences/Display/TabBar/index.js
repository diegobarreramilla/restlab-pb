import React from 'react';
import get from 'lodash/get';
import { useSelector, useDispatch } from 'react-redux';
import { savePreferences } from 'providers/ReduxStore/slices/app';
import { CheckboxSetting } from '../../SettingsLayout';

const TabBar = () => {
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
      label="Show the tab bar"
      description="When it is hidden, requests still open as tabs: switch between them from the sidebar or with Switch to Next Tab, and close them with Close Tab (see Keybindings)."
      data-testid="display-show-tab-bar"
      checked={showTabBar}
      onChange={handleChange}
    />
  );
};

export default TabBar;
