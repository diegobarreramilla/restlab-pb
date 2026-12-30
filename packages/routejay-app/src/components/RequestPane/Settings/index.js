import React, { useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import get from 'lodash/get';
import { IconTag } from '@tabler/icons';
import { utils } from '@routejay/common';
import ToggleSelector from 'components/RequestPane/Settings/ToggleSelector';
import SettingsInput from 'components/SettingsInput';
import InheritableSettingsInput from 'components/InheritableSettingsInput';
import { updateItemSettings, toggleAppMode } from 'providers/ReduxStore/slices/collections';
import { setTabAppPreview } from 'providers/ReduxStore/slices/tabs';
import { saveRequest, sendRequest } from 'providers/ReduxStore/slices/collections/actions';
import Tags from './Tags/index';
import { useTranslation } from 'react-i18next';

// Default settings configuration
const DEFAULT_SETTINGS = {
  encodeUrl: false,
  followRedirects: true,
  maxRedirects: utils.DEFAULT_MAX_REDIRECTS,
  timeout: 'inherit',
  forwardAuthorizationHeader: true
};

const Settings = ({ item, collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  // Get current settings with defaults applied
  const getPropertyFromDraftOrRequest = (propertyKey) =>
    item.draft ? get(item, `draft.${propertyKey}`, {}) : get(item, propertyKey, {});

  const rawSettings = getPropertyFromDraftOrRequest('settings');
  const settings = { ...DEFAULT_SETTINGS, ...rawSettings };
  const { encodeUrl, followRedirects, maxRedirects, timeout, forwardAuthorizationHeader } = settings;
  const enableApp = getPropertyFromDraftOrRequest('app.enabled') === true;

  // Reusable function to update settings
  const updateSetting = useCallback((settingUpdate) => {
    const updatedSettings = { ...settings, ...settingUpdate };
    dispatch(updateItemSettings({
      collectionUid: collection.uid,
      itemUid: item.uid,
      settings: updatedSettings
    }));
  }, [dispatch, collection.uid, item.uid, settings]);

  // Setting change handlers
  const onToggleUrlEncoding = useCallback(() =>
    updateSetting({ encodeUrl: !encodeUrl }), [encodeUrl, updateSetting]);

  const onToggleFollowRedirects = useCallback(() =>
    updateSetting({ followRedirects: !followRedirects }), [followRedirects, updateSetting]);

  const onToggleForwardAuthorizationOnRedirect = useCallback(() =>
    updateSetting({ forwardAuthorizationHeader: !forwardAuthorizationHeader }), [forwardAuthorizationHeader, updateSetting]);

  const onToggleEnableApp = useCallback(() => {
    const next = !enableApp;
    dispatch(toggleAppMode({ enabled: next, itemUid: item.uid, collectionUid: collection.uid }));
    if (next) {
      dispatch(setTabAppPreview({ uid: item.uid, appPreview: false }));
    }
  }, [enableApp, dispatch, item.uid, collection.uid]);

  const onMaxRedirectsChange = useCallback((e) => {
    const value = e.target.value;
    // Only allow empty string or digits
    if (value === '' || /^\d+$/.test(value)) {
      const numericValue = value === '' ? 0 : parseInt(value, 10);
      updateSetting({ maxRedirects: numericValue });
    }
  }, [updateSetting]);

  const onTimeoutChange = useCallback((e) => {
    const value = e.target.value;
    // Only allow empty string or digits
    if (value === '' || /^\d+$/.test(value)) {
      const numericValue = value === '' ? 0 : parseInt(value, 10);
      updateSetting({ timeout: numericValue });
    }
  }, [updateSetting]);

  // Check if timeout is inherited
  const isTimeoutInherited = timeout === 'inherit' || timeout === undefined || timeout === null;

  const handleTimeoutDropdownSelect = useCallback((option) => {
    if (option === 'inherit') {
      updateSetting({ timeout: 'inherit' });
    } else if (option === 'custom') {
      // Switch to custom value - start with 0
      updateSetting({ timeout: 0 });
    }
  }, [updateSetting]);

  // Keyboard shortcut handlers
  const onSave = useCallback(() => {
    dispatch(saveRequest(item.uid, collection.uid));
  }, [dispatch, item.uid, collection.uid]);

  const onRun = useCallback(() => {
    dispatch(sendRequest(item, collection.uid));
  }, [dispatch, item, collection.uid]);

  // Keyboard shortcut handler for input fields
  const handleKeyDown = useCallback((e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      onSave();
    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      onRun();
    }
  }, [onSave, onRun]);

  return (
    <div className="h-full w-full">
      <div className="text-xs mb-4 text-muted">{t('REQUEST_PANE.CONFIGURE_REQUEST_SETTINGS_FOR_THIS_ITEM')}</div>
      <div className="routejay-form">
        <div className="mb-6">
          <h3 className="text-xs font-medium flex items-center gap-1 mb-4">
            <IconTag size={16} />
            {t('COMMON.TAGS')}
          </h3>
          <Tags item={item} collection={collection} />
        </div>

        <div className="flex flex-col gap-4">

          <div className="flex flex-col gap-4">
            <ToggleSelector
              checked={encodeUrl}
              onChange={onToggleUrlEncoding}
              label={t('REQUEST_PANE.URL_ENCODING')}
              description={t('REQUEST_PANE.AUTOMATICALLY_ENCODE_QUERY_PARAMETERS_IN_THE')}
              size="medium"
              data-testid="encode-url-toggle"
            />
          </div>

          <div className="flex flex-col gap-4">
            <ToggleSelector
              checked={followRedirects}
              onChange={onToggleFollowRedirects}
              label={t('REQUEST_PANE.AUTOMATICALLY_FOLLOW_REDIRECTS')}
              description={t('REQUEST_PANE.FOLLOW_HTTP_REDIRECTS_AUTOMATICALLY')}
              size="medium"
              data-testid="follow-redirects-toggle"
            />
          </div>

          <div className="flex flex-col gap-4">
            <ToggleSelector
              checked={forwardAuthorizationHeader}
              onChange={onToggleForwardAuthorizationOnRedirect}
              label={t('REQUEST_PANE.FORWARD_AUTHORIZATION_ON_REDIRECT')}
              description={t('REQUEST_PANE.SEND_AUTHORIZATION_AND_PROXY_AUTHORIZATION_HEADERS')}
              size="medium"
              data-testid="forward-auth-header-toggle"
            />
          </div>

          {item.type === 'http-request' && (
            <div className="flex flex-col gap-4">
              <ToggleSelector
                checked={enableApp}
                onChange={onToggleEnableApp}
                label={t('REQUEST_PANE.ENABLE_APP')}
                description={t('REQUEST_PANE.SHOW_THE_APP_TAB_AND_APP')}
                size="medium"
                data-testid="enable-app-toggle"
              />
            </div>
          )}

          <SettingsInput
            id="maxRedirects"
            label={t('REQUEST_PANE.MAX_REDIRECTS')}
            value={maxRedirects}
            onChange={onMaxRedirectsChange}
            description={t('REQUEST_PANE.SET_A_LIMIT_FOR_THE_NUMBER')}
            onKeyDown={handleKeyDown}
          />

          <InheritableSettingsInput
            id="timeout"
            label={t('REQUEST_PANE.TIMEOUT_MS')}
            value={timeout}
            description={t('REQUEST_PANE.SET_MAXIMUM_TIME_TO_WAIT_BEFORE')}
            onKeyDown={handleKeyDown}
            isInherited={isTimeoutInherited}
            onDropdownSelect={handleTimeoutDropdownSelect}
            onValueChange={(e) => !isTimeoutInherited && onTimeoutChange(e)}
            onCustomValueReset={() => updateSetting({ timeout: 'inherit' })}
          />
        </div>
      </div>
    </div>
  );
};

export default Settings;
