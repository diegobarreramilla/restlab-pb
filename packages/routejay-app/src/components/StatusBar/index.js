import React, { useContext, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { selectActiveTab } from 'src/selectors/tab';
import Cookies from 'components/Cookies';
import Portal from 'components/Portal';
import { openConsole } from 'providers/ReduxStore/slices/logs';
import { HotkeysContext } from 'providers/Hotkeys';
import { useApp } from 'providers/App';
import { useTheme } from 'providers/Theme';
import useGitCurrentBranch from 'hooks/useGitCurrentBranch';
import StyledWrapper from './StyledWrapper';

// A status bar in segments, like a tiling desktop's bar: what the open collection runs against on the left,
// the look and the app's own tools on the right. A segment with nothing to say is left out.
const StatusBar = () => {
  const dispatch = useDispatch();
  const { t } = useTranslation();
  const { runCommand } = useContext(HotkeysContext);
  const activeTab = useSelector(selectActiveTab);
  const collection = useSelector((state) => state.collections.collections.find((one) => one.uid === activeTab?.collectionUid));
  const logs = useSelector((state) => state.logs.logs);
  const strictNetwork = useSelector((state) => state.app.preferences?.general?.strictNetwork === true);
  const mosaico = useSelector((state) => state.app.preferences?.appearance?.mosaico !== false);
  const [cookiesOpen, setCookiesOpen] = useState(false);
  const { version } = useApp();
  const { displayedTheme, themeVariantLight, themeVariantDark, themeOptions } = useTheme();
  const branch = useGitCurrentBranch(collection?.pathname);

  const errorCount = logs.filter((log) => log.type === 'error').length;
  const themeId = displayedTheme === 'light' ? themeVariantLight : themeVariantDark;
  const themeName = (themeOptions[displayedTheme] || []).find((option) => option.id === themeId)?.name;
  const environment = collection?.environments?.find((one) => one.uid === collection.activeEnvironmentUid);

  return (
    <StyledWrapper>
      {cookiesOpen && (
        <Portal>
          <Cookies
            onClose={() => {
              setCookiesOpen(false);
              document.querySelector('[data-trigger="cookies"]').focus();
            }}
            aria-modal="true"
            role="dialog"
            aria-labelledby="cookies-title"
            aria-describedby="cookies-description"
          />
        </Portal>
      )}

      <div className="status-bar">
        {branch && (
          <span className="segment" data-testid="status-branch" title={t('STATUS_BAR.BRANCH')}>{branch}</span>
        )}
        {collection && (
          <span className="segment" data-testid="status-environment" title={t('STATUS_BAR.ENVIRONMENT')}>
            {environment ? environment.name : t('STATUS_BAR.NO_ENVIRONMENT')}
          </span>
        )}
        {strictNetwork && (
          <span className="segment" data-testid="status-strict-network">{t('STATUS_BAR.STRICT_NETWORK')}</span>
        )}

        <span className="segment push" data-testid="status-theme">
          {themeName ? `${themeName} · ` : ''}
          {mosaico ? t('STATUS_BAR.MOSAICO') : t('STATUS_BAR.CLASSIC')}
        </span>
        <button
          type="button"
          className="segment segment-button"
          data-trigger="cookies"
          onClick={() => setCookiesOpen(true)}
          aria-label={t('STATUS_BAR.OPEN_COOKIES')}
        >
          {t('STATUS_BAR.COOKIES')}
        </button>
        <button
          type="button"
          className={`segment segment-button ${errorCount > 0 ? 'has-errors' : ''}`}
          data-trigger="dev-tools"
          onClick={() => dispatch(openConsole())}
          aria-label={errorCount > 0 ? t('STATUS_BAR.OPEN_DEV_TOOLS_ERRORS', { count: errorCount }) : t('STATUS_BAR.OPEN_DEV_TOOLS')}
        >
          {t('STATUS_BAR.DEV_TOOLS')}
          {errorCount > 0 && <span className="error-count">{errorCount}</span>}
        </button>
        <button
          type="button"
          className="segment segment-button preferences-button"
          data-trigger="preferences"
          onClick={() => runCommand('preferences.open')}
          aria-label={t('STATUS_BAR.OPEN_PREFERENCES')}
        >
          {t('STATUS_BAR.PREFERENCES')}
        </button>
        <span className="segment" data-testid="status-version">v{version}</span>
      </div>
    </StyledWrapper>
  );
};

export default StatusBar;
