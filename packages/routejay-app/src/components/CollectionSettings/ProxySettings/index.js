import React from 'react';
import InfoTip from 'components/InfoTip';
import SensitiveFieldWarning from 'components/SensitiveFieldWarning';
import SingleLineEditor from 'components/SingleLineEditor';
import StyledWrapper from './StyledWrapper';
import { useDispatch } from 'react-redux';
import { updateCollectionProxy } from 'providers/ReduxStore/slices/collections';
import { saveCollectionSettings } from 'providers/ReduxStore/slices/collections/actions';
import { get } from 'lodash';
import toast from 'react-hot-toast';
import Button from 'ui/Button';
import { useTheme } from 'providers/Theme';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const ProxySettings = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { storedTheme } = useTheme();
  const initialProxyConfig = {
    inherit: true,
    config: {
      protocol: 'http',
      hostname: '',
      port: '',
      auth: {
        username: '',
        password: ''
      },
      bypassProxy: ''
    }
  };

  // Get proxy from draft.routejayConfig if it exists, otherwise from routejayConfig
  const currentProxyConfig = collection.draft?.routejayConfig
    ? get(collection, 'draft.routejayConfig.proxy', initialProxyConfig)
    : get(collection, 'routejayConfig.proxy', initialProxyConfig);

  const proxyPassword = currentProxyConfig.config?.auth?.password || '';

  const validateHostnameOnChange = (hostname) => {
    if (hostname && hostname.length > 1024) {
      toast.error(t('COLLECTION_SETTINGS.HOSTNAME_MUST_BE_LESS_THAN_1024'));
      return false;
    }
    return true;
  };

  const validatePortOnChange = (port) => {
    if (!port || port === '') {
      return true; // Allow empty port during typing
    }
    const portNum = Number(port);
    if (isNaN(portNum)) {
      toast.error(t('COLLECTION_SETTINGS.PORT_MUST_BE_A_VALID_NUMBER'));
      return false;
    }
    if (portNum < 1 || portNum > 65535) {
      toast.error(t('COLLECTION_SETTINGS.PORT_MUST_BE_BETWEEN_1_AND'));
      return false;
    }
    return true;
  };

  const validateAuthUsernameOnChange = (username) => {
    if (username && username.length > 1024) {
      toast.error(t('COLLECTION_SETTINGS.USERNAME_MUST_BE_LESS_THAN_1024'));
      return false;
    }
    return true;
  };

  const validateAuthPasswordOnChange = (password) => {
    if (password && password.length > 1024) {
      toast.error(t('COLLECTION_SETTINGS.PASSWORD_MUST_BE_LESS_THAN_1024'));
      return false;
    }
    return true;
  };

  const validateBypassProxyOnChange = (bypassProxy) => {
    if (bypassProxy && bypassProxy.length > 1024) {
      toast.error(t('COLLECTION_SETTINGS.BYPASS_PROXY_MUST_BE_LESS_THAN'));
      return false;
    }
    return true;
  };

  // Helper to update proxy config
  const updateProxy = (updates) => {
    const updatedProxy = { ...currentProxyConfig, ...updates };
    dispatch(updateCollectionProxy({
      collectionUid: collection.uid,
      proxy: updatedProxy
    }));
  };

  const handleSave = () => dispatch(saveCollectionSettings(collection.uid));

  const handleEnabledChange = (e) => {
    const value = e.target.value;
    // Map UI values to new format
    if (value === 'inherit') {
      updateProxy({ disabled: false, inherit: true });
    } else if (value === 'true') {
      updateProxy({ disabled: false, inherit: false });
    } else {
      updateProxy({ disabled: true, inherit: false });
    }
  };

  const handleProtocolChange = (e) => {
    updateProxy({
      config: {
        ...currentProxyConfig.config,
        protocol: e.target.value
      }
    });
  };

  const handleHostnameChange = (hostname) => {
    if (validateHostnameOnChange(hostname)) {
      updateProxy({
        config: {
          ...currentProxyConfig.config,
          hostname
        }
      });
    }
  };

  const handlePortChange = (e) => {
    const port = e.target.value ? Number(e.target.value) : '';
    if (validatePortOnChange(port)) {
      updateProxy({
        config: {
          ...currentProxyConfig.config,
          port
        }
      });
    }
  };

  const handleAuthEnabledChange = (e) => {
    updateProxy({
      config: {
        ...currentProxyConfig.config,
        auth: {
          ...currentProxyConfig.config.auth,
          disabled: !e.target.checked
        }
      }
    });
  };

  const handleAuthUsernameChange = (username) => {
    if (validateAuthUsernameOnChange(username)) {
      updateProxy({
        config: {
          ...currentProxyConfig.config,
          auth: {
            ...currentProxyConfig.config.auth,
            username
          }
        }
      });
    }
  };

  const handleAuthPasswordChange = (password) => {
    if (validateAuthPasswordOnChange(password)) {
      updateProxy({
        config: {
          ...currentProxyConfig.config,
          auth: {
            ...currentProxyConfig.config.auth,
            password
          }
        }
      });
    }
  };

  const handleBypassProxyChange = (e) => {
    const bypassProxy = e.target.value;
    if (validateBypassProxyOnChange(bypassProxy)) {
      updateProxy({
        config: {
          ...currentProxyConfig.config,
          bypassProxy
        }
      });
    }
  };

  // Map new format to UI values
  const disabled = currentProxyConfig.disabled || false;
  const inherit = currentProxyConfig.inherit !== undefined ? currentProxyConfig.inherit : true;
  const enabledValue = disabled ? 'false' : (inherit ? 'inherit' : 'true');

  return (
    <StyledWrapper className="h-full w-full">
      <div className="text-xs mb-4 text-muted">{t('COLLECTION_SETTINGS.CONFIGURE_PROXY_SETTINGS_FOR_THIS_COLLECTION')}</div>
      <div className="routejay-form">
        <div className="mb-3 flex items-center">
          <label className="settings-label flex items-center" htmlFor="enabled">
            {t('COLLECTION_SETTINGS.CONFIG')}
            <InfoTip infotipId="request-var">
              <div>
                <ul>
                  <li><Trans i18nKey="COLLECTION_SETTINGS.INHERIT_INHERIT_FROM_GLOBAL_PREFERENCES" components={{ c0: <span style={{ width: '50px', display: 'inline-block' }} /> }} /></li>
                  <li><Trans i18nKey="COLLECTION_SETTINGS.ENABLED_USE_COLLECTION_SPECIFIC_PROXY_CONFIG" components={{ c0: <span style={{ width: '50px', display: 'inline-block' }} /> }} /></li>
                  <li><Trans i18nKey="COLLECTION_SETTINGS.DISABLED_DISABLE_PROXY_FOR_THIS_COLLECTION" components={{ c0: <span style={{ width: '50px', display: 'inline-block' }} /> }} /></li>
                </ul>
              </div>
            </InfoTip>
          </label>
          <div className="flex items-center">
            <label className="flex items-center">
              <input
                type="radio"
                name="enabled"
                value="inherit"
                checked={enabledValue === 'inherit'}
                onChange={handleEnabledChange}
                className="mr-1"
              />
              {t('COLLECTION_SETTINGS.INHERIT')}
            </label>
            <label className="flex items-center ml-4">
              <input
                type="radio"
                name="enabled"
                value="true"
                checked={enabledValue === 'true'}
                onChange={handleEnabledChange}
                className="mr-1"
              />
              {t('COLLECTION_SETTINGS.ENABLED')}
            </label>
            <label className="flex items-center ml-4">
              <input
                type="radio"
                name="enabled"
                value="false"
                checked={enabledValue === 'false'}
                onChange={handleEnabledChange}
                className="mr-1"
              />
              {t('COLLECTION_SETTINGS.DISABLED')}
            </label>
          </div>
        </div>
        {enabledValue === 'true' && (
          <>
            <div className="mb-3 flex items-center">
              <label className="settings-label" htmlFor="protocol">
                {t('COLLECTION_SETTINGS.PROTOCOL')}
              </label>
              <div className="flex items-center">
                <label className="flex items-center">
                  <input
                    type="radio"
                    name="protocol"
                    value="http"
                    checked={(currentProxyConfig.config?.protocol || 'http') === 'http'}
                    onChange={handleProtocolChange}
                    className="mr-1"
                  />
                  HTTP
                </label>
                <label className="flex items-center ml-4">
                  <input
                    type="radio"
                    name="protocol"
                    value="https"
                    checked={(currentProxyConfig.config?.protocol || 'http') === 'https'}
                    onChange={handleProtocolChange}
                    className="mr-1"
                  />
                  HTTPS
                </label>
                <label className="flex items-center ml-4">
                  <input
                    type="radio"
                    name="protocol"
                    value="socks4"
                    checked={(currentProxyConfig.config?.protocol || 'http') === 'socks4'}
                    onChange={handleProtocolChange}
                    className="mr-1"
                  />
                  SOCKS4
                </label>
                <label className="flex items-center ml-4">
                  <input
                    type="radio"
                    name="protocol"
                    value="socks5"
                    checked={(currentProxyConfig.config?.protocol || 'http') === 'socks5'}
                    onChange={handleProtocolChange}
                    className="mr-1"
                  />
                  SOCKS5
                </label>
              </div>
            </div>
            <div className="mb-3 flex items-center">
              <label className="settings-label">
                {t('COLLECTION_SETTINGS.HOSTNAME')}
              </label>
              <div className="single-line-editor-wrapper">
                <SingleLineEditor
                  value={currentProxyConfig.config?.hostname || ''}
                  theme={storedTheme}
                  onSave={handleSave}
                  onChange={handleHostnameChange}
                  collection={collection}
                  isCompact
                  data-testid="collection-proxy-hostname"
                />
              </div>
            </div>
            <div className="mb-3 flex items-center">
              <label className="settings-label" htmlFor="port">
                {t('COMMON.PORT')}
              </label>
              <input
                id="port"
                data-testid="collection-proxy-port"
                type="number"
                name="port"
                className="block textbox"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
                onChange={handlePortChange}
                value={currentProxyConfig.config?.port || ''}
              />
            </div>
            <div className="mb-3 flex items-center">
              <label className="settings-label" htmlFor="auth.disabled">
                {t('COMMON.AUTH')}
              </label>
              <input
                type="checkbox"
                name="auth.disabled"
                checked={!currentProxyConfig.config?.auth?.disabled}
                onChange={handleAuthEnabledChange}
              />
            </div>
            <div>
              <div className="mb-3 flex items-center">
                <label className="settings-label">
                  {t('COMMON.USERNAME')}
                </label>
                <div className="single-line-editor-wrapper">
                  <SingleLineEditor
                    value={currentProxyConfig.config?.auth?.username || ''}
                    theme={storedTheme}
                    onSave={handleSave}
                    onChange={handleAuthUsernameChange}
                    collection={collection}
                    isCompact
                    data-testid="collection-proxy-username"
                  />
                </div>
              </div>
              <div className="mb-3 flex items-center">
                <label className="settings-label">
                  {t('COMMON.PASSWORD')}
                </label>
                <div className="single-line-editor-wrapper flex items-center">
                  <SingleLineEditor
                    value={proxyPassword}
                    theme={storedTheme}
                    onSave={handleSave}
                    onChange={handleAuthPasswordChange}
                    collection={collection}
                    isSecret={true}
                    isCompact
                    data-testid="collection-proxy-password"
                  />
                  <SensitiveFieldWarning fieldName="proxy-password" secretName="password" value={proxyPassword} collection={collection} onReplaceValue={handleAuthPasswordChange} />
                </div>
              </div>
            </div>
            <div className="mb-3 flex items-center">
              <label className="settings-label" htmlFor="bypassProxy">
                {t('COLLECTION_SETTINGS.PROXY_BYPASS')}
              </label>
              <input
                id="bypassProxy"
                type="text"
                name="bypassProxy"
                className="block textbox"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
                onChange={handleBypassProxyChange}
                value={currentProxyConfig.config?.bypassProxy || ''}
              />
            </div>
          </>
        )}
        <div className="mt-6">
          <Button type="submit" size="sm" onClick={handleSave}>
            {t('COMMON.SAVE')}
          </Button>
        </div>
      </div>
    </StyledWrapper>
  );
};

export default ProxySettings;
