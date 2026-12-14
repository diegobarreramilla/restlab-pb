import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'providers/Theme';
import { fromRestlabTheme } from 'themes/import';
import StyledWrapper from './StyledWrapper';

const failureMessage = (t, error) => (String(error?.message).includes('STRICT_NETWORK')
  ? t('THEMES.CATALOG_STRICT')
  : t('THEMES.CATALOG_FAILED', { reason: error?.message }));

// The optional catalog of free themes. Nothing is downloaded until the user opens it.
const ThemeCatalog = () => {
  const { t } = useTranslation();
  const { themeOptions, importTheme } = useTheme();
  const [catalog, setCatalog] = useState({ status: 'closed', entries: [] });
  const [installing, setInstalling] = useState(null);

  const installedNames = new Set([...themeOptions.light, ...themeOptions.dark].map((option) => option.name));

  const openCatalog = async () => {
    setCatalog({ status: 'loading', entries: [] });
    try {
      const entries = await window.ipcRenderer.invoke('renderer:themes:catalog');
      setCatalog({ status: 'open', entries });
    } catch (error) {
      setCatalog({ status: 'failed', entries: [], message: failureMessage(t, error) });
    }
  };

  const install = async (entry) => {
    setInstalling(entry.id);
    try {
      const downloaded = await window.ipcRenderer.invoke('renderer:themes:catalog-theme', entry.file);
      const file = fromRestlabTheme(JSON.stringify(downloaded));
      await importTheme(file);
      toast.success(t('THEMES.IMPORTED', { name: file.name }));
    } catch (error) {
      toast.error(failureMessage(t, error));
    } finally {
      setInstalling(null);
    }
  };

  return (
    <StyledWrapper className="flex flex-col gap-2" data-testid="theme-catalog">
      <div className="theme-variant-label">{t('THEMES.CATALOG_TITLE')}</div>
      <div className="catalog-hint">{t('THEMES.CATALOG_HINT')}</div>
      {catalog.status !== 'open' && (
        <div>
          <button
            type="button"
            className="theme-mode-option"
            data-testid="theme-catalog-open"
            disabled={catalog.status === 'loading'}
            onClick={openCatalog}
          >
            {catalog.status === 'loading' ? t('THEMES.CATALOG_LOADING') : t('THEMES.CATALOG_OPEN')}
          </button>
        </div>
      )}
      {catalog.status === 'failed' && <div className="catalog-error" data-testid="theme-catalog-error">{catalog.message}</div>}
      {catalog.status === 'open' && (
        <ul className="catalog-list">
          {catalog.entries.map((entry) => (
            <li key={entry.id} className="catalog-entry" data-testid={`theme-catalog-${entry.id}`}>
              <span className="catalog-swatch" style={{ background: entry.colors?.bg, color: entry.colors?.fg, borderColor: entry.colors?.accent }}>
                Aa
              </span>
              <span className="catalog-name">{entry.name}</span>
              <span className="catalog-meta">
                {[entry.author, entry.license, t(entry.mode === 'dark' ? 'THEMES.MODE_DARK' : 'THEMES.MODE_LIGHT')].filter(Boolean).join(' · ')}
              </span>
              {installedNames.has(entry.name) ? (
                <span className="catalog-meta">{t('THEMES.CATALOG_INSTALLED')}</span>
              ) : (
                <button
                  type="button"
                  className="catalog-install"
                  data-testid={`theme-catalog-install-${entry.id}`}
                  disabled={installing !== null}
                  onClick={() => install(entry)}
                >
                  {installing === entry.id ? t('THEMES.CATALOG_INSTALLING') : t('THEMES.CATALOG_INSTALL')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </StyledWrapper>
  );
};

export default ThemeCatalog;
