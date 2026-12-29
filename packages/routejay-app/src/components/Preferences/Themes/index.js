import React from 'react';
import { rgba } from 'polished';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'providers/Theme';
import { importThemeFile, fromOmarchyColors } from 'themes/import';
import { IconBrightnessUp, IconMoon, IconDeviceDesktop } from '@tabler/icons';
import ThemeCatalog from './ThemeCatalog';
import { importFailureReason } from './themeErrors';
import AppearanceSettings from './AppearanceSettings';
import StyledWrapper from './StyledWrapper';

const ThemePreview = ({ themeId, isDark }) => {
  const { getThemeById } = useTheme();
  const theme = getThemeById(themeId) || getThemeById(isDark ? 'dark' : 'light');

  const bgColor = theme.background.base;
  const sidebarColor = theme.sidebar.bg;
  const lineColor = rgba(theme.brand, 0.5);

  return (
    <div className="theme-preview" style={{ background: bgColor, border: `1px solid ${lineColor}` }}>
      <div className="theme-preview-sidebar" style={{ background: sidebarColor }} />
      <div className="theme-preview-main">
        <div className="theme-preview-line" style={{ background: lineColor }} />
        <div className="theme-preview-line" style={{ background: lineColor, width: '60%' }} />
        <div className="theme-preview-line" style={{ background: lineColor, width: '70%' }} />
      </div>
    </div>
  );
};

const ThemeVariantCard = ({ theme, isSelected, onClick, onRemove }) => {
  const { t } = useTranslation();
  const isDark = theme.mode === 'dark';

  return (
    <div
      className={`theme-variant-card ${isSelected ? 'selected' : ''}`}
      data-testid={`theme-variant-${theme.id}`}
      onClick={onClick}
    >
      <ThemePreview themeId={theme.id} isDark={isDark} />
      <span className="theme-variant-name">{theme.name}</span>
      {theme.imported && (
        <button
          type="button"
          className="theme-remove"
          data-testid={`theme-remove-${theme.id}`}
          onClick={(event) => {
            event.stopPropagation();
            onRemove(theme.id);
          }}
        >
          {t('THEMES.REMOVE')}
        </button>
      )}
    </div>
  );
};

// Each source is read by the main process and turned into a routejay-theme.json here.
const IMPORT_SOURCES = {
  file: { channel: 'renderer:themes:pick-file', toTheme: importThemeFile },
  omarchy: {
    channel: 'renderer:themes:pick-omarchy-folder',
    toTheme: ({ folderName, content }) => fromOmarchyColors(content, folderName)
  }
};

const Themes = () => {
  const {
    storedTheme,
    setStoredTheme,
    themeVariantLight,
    setThemeVariantLight,
    themeVariantDark,
    setThemeVariantDark,
    themeOptions,
    importTheme,
    removeTheme
  } = useTheme();
  const { t } = useTranslation();

  const lightThemes = themeOptions.light;
  const darkThemes = themeOptions.dark;

  const handleImport = async (sourceKey) => {
    const source = IMPORT_SOURCES[sourceKey];
    try {
      const picked = await window.ipcRenderer.invoke(source.channel);
      if (!picked) return;
      const file = source.toTheme(picked);
      await importTheme(file);
      toast.success(t('THEMES.IMPORTED', { name: file.name }));
    } catch (error) {
      toast.error(t('THEMES.IMPORT_FAILED', { reason: importFailureReason(t, error) }));
    }
  };

  const handleRemove = (id) => removeTheme(id).catch((error) => toast.error(t('THEMES.REMOVE_FAILED', { reason: error.message })));

  const themeModes = [
    { key: 'light', label: t('COMMON.LIGHT'), icon: IconBrightnessUp },
    { key: 'dark', label: t('COMMON.DARK'), icon: IconMoon },
    { key: 'system', label: t('COMMON.SYSTEM'), icon: IconDeviceDesktop }
  ];

  const handleModeChange = (mode) => {
    setStoredTheme(mode);
  };

  const renderThemeVariants = (themes, selectedVariant, onSelect, label) => (
    <div className="theme-variant-section">
      <div className="theme-variant-label">{label}</div>
      <div className="theme-variants">
        {themes.map((theme) => (
          <ThemeVariantCard
            key={theme.id}
            theme={theme}
            isSelected={selectedVariant === theme.id}
            onClick={() => onSelect(theme.id)}
            onRemove={handleRemove}
          />
        ))}
      </div>
    </div>
  );

  return (
    <StyledWrapper>
      <div className="flex flex-col gap-4 w-full appearance-container">
        <div>
          <div className="section-header">{t('COMMON.APPEARANCE')}</div>
        </div>

        <AppearanceSettings />

        <div className="section-divider" />

        <div className="flex gap-3 theme-mode-selector justify-start">
          {themeModes.map((mode) => {
            const Icon = mode.icon;
            const isSelected = storedTheme === mode.key;

            return (
              <button
                key={mode.key}
                onClick={() => handleModeChange(mode.key)}
                className={`theme-mode-option relative ${isSelected ? 'selected' : ''}`}
              >
                <div className="flex items-center justify-start gap-2">
                  <Icon size={16} strokeWidth={1.5} />
                  <span>{mode.label}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="section-divider" />

        {storedTheme === 'light' && (
          <>
            {renderThemeVariants(lightThemes, themeVariantLight, setThemeVariantLight, t('MESSAGES.LIGHT_THEME_TITLE'))}
          </>
        )}

        {storedTheme === 'dark' && (
          <>
            {renderThemeVariants(darkThemes, themeVariantDark, setThemeVariantDark, t('MESSAGES.DARK_THEME_TITLE'))}
          </>
        )}

        {storedTheme === 'system' && (
          <>
            {renderThemeVariants(lightThemes, themeVariantLight, setThemeVariantLight, t('MESSAGES.LIGHT_THEME_TITLE'))}
            <div className="section-divider" />
            {renderThemeVariants(darkThemes, themeVariantDark, setThemeVariantDark, t('MESSAGES.DARK_THEME_TITLE'))}
          </>
        )}

        <div className="section-divider" />

        <div className="flex flex-col gap-2">
          <div className="theme-variant-label">{t('THEMES.IMPORT_TITLE')}</div>
          <div className="flex gap-3">
            <button type="button" className="theme-mode-option" data-testid="theme-import-file" onClick={() => handleImport('file')}>
              {t('THEMES.IMPORT_FILE')}
            </button>
            <button type="button" className="theme-mode-option" data-testid="theme-import-omarchy" onClick={() => handleImport('omarchy')}>
              {t('THEMES.IMPORT_OMARCHY')}
            </button>
          </div>
          <div className="theme-import-hint">{t('THEMES.IMPORT_HINT')}</div>
        </div>

        <div className="section-divider" />

        <ThemeCatalog />
      </div>
    </StyledWrapper>
  );
};

export default Themes;
