import React from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { savePreferences, clearHttpHttpsAgentCache } from 'providers/ReduxStore/slices/app';
import toast from 'react-hot-toast';
import get from 'lodash/get';
import { IconEraser } from '@tabler/icons';
import useFileCache from 'hooks/useFileCache';
import { useTheme } from 'providers/Theme';
import ToggleSwitch from 'components/ToggleSwitch';
import ActionIcon from 'ui/ActionIcon';
import StyledWrapper from './StyledWrapper';
import { formatSize } from 'utils/common';
import { APP_NAME } from 'utils/branding';
import { useTranslation } from 'react-i18next';

const Cache = () => {
  const { t } = useTranslation();
  const preferences = useSelector((state) => state.app.preferences);
  const dispatch = useDispatch();
  const { theme } = useTheme();

  const fileCacheEnabled = get(preferences, 'cache.file.enabled', false);
  const sslSessionEnabled = get(preferences, 'cache.sslSession.enabled', false);

  const { size: fileCacheSize, clear: clearFileCache } = useFileCache();

  const persist = (next) => {
    dispatch(savePreferences({ ...preferences, cache: next })).catch(() => {
      toast.error(t('PREFERENCES.FAILED_TO_UPDATE_CACHE_PREFERENCES'));
    });
  };

  const handleToggleFileCache = () => {
    persist({
      ...preferences.cache,
      file: { enabled: !fileCacheEnabled }
    });
  };

  const handleToggleSslSession = () => {
    const next = !sslSessionEnabled;
    persist({
      ...preferences.cache,
      sslSession: { enabled: next }
    });
    if (!next) {
      dispatch(clearHttpHttpsAgentCache()).catch(() => {});
    }
  };

  const handleClearFileCache = async () => {
    try {
      await clearFileCache();
      toast.success(t('PREFERENCES.FILE_CACHE_CLEARED'));
    } catch (error) {
      toast.error(t('PREFERENCES.FAILED_TO_CLEAR_FILE_CACHE'));
    }
  };

  const handleClearSslSession = () => {
    dispatch(clearHttpHttpsAgentCache())
      .then(() => toast.success(t('PREFERENCES.SSL_SESSION_CACHE_CLEARED')))
      .catch(() => toast.error(t('PREFERENCES.FAILED_TO_CLEAR_SSL_SESSION_CACHE')));
  };

  return (
    <StyledWrapper className="w-full">
      <div className="cache-section-title">{t('PREFERENCES.CACHE')}</div>

      <div className="cache-item">
        <div className="cache-item-header">
          <div className="cache-item-title-group">
            <span className="cache-item-title">{t('PREFERENCES.FILE_CACHE')}</span>
            <span className="beta-badge">{t('COMMON.BETA')}</span>
          </div>
          <ToggleSwitch
            data-testid="cache.file.enabled"
            isOn={fileCacheEnabled}
            handleToggle={handleToggleFileCache}
            size="2xs"
            activeColor={theme.primary.solid}
          />
        </div>
        <div className="cache-item-body">
          <div className="cache-item-body-text">
            <p className="cache-item-description">
              {t('PREFERENCES.LOADS_YOUR_WORKSPACE_FASTER_BY_CACHING', { APP_NAME })}
            </p>
            <p className="cache-item-size">
              {t('PREFERENCES.CACHE_SIZE')} <strong>{fileCacheSize == null ? '—' : formatSize(fileCacheSize)}</strong>
            </p>
          </div>
          <ActionIcon
            label={t('PREFERENCES.CLEAR_CACHE')}
            onClick={handleClearFileCache}
            disabled={!fileCacheSize}
            colorOnHover={theme.colors.text.danger}
          >
            <IconEraser size={16} strokeWidth={1.5} />
          </ActionIcon>
        </div>
      </div>

      <div className="cache-item">
        <div className="cache-item-header">
          <div className="cache-item-title-group">
            <span className="cache-item-title">{t('PREFERENCES.SSL_SESSION_CACHE')}</span>
          </div>
          <ToggleSwitch
            data-testid="sslSession.enabled"
            isOn={sslSessionEnabled}
            handleToggle={handleToggleSslSession}
            size="2xs"
            activeColor={theme.primary.solid}
          />
        </div>
        <div className="cache-item-body">
          <div className="cache-item-body-text">
            <p className="cache-item-description">
              {t('PREFERENCES.REUSES_TLS_SESSIONS_AND_CONNECTIONS_ACROSS')}
            </p>
          </div>
          <ActionIcon
            label={t('PREFERENCES.CLEAR_CACHE')}
            onClick={handleClearSslSession}
            colorOnHover={theme.colors.text.danger}
          >
            <IconEraser size={16} strokeWidth={1.5} />
          </ActionIcon>
        </div>
      </div>
    </StyledWrapper>
  );
};

export default Cache;
