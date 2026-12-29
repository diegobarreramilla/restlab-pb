import React from 'react';
import { Validator } from 'jsonschema';
import toast from 'react-hot-toast';
import { parseToRgb } from 'polished';
import themes, { getLightThemes, getDarkThemes, RETIRED_THEME_IDS } from 'themes/index';
import { deriveThemeFile } from 'themes/derive';
import { validateThemeFile, themeIdFor } from 'themes/import';
import {
  appearanceVariables,
  applyAppearanceToTheme,
  loadAppearanceFonts,
  normalizeAppearance
} from 'themes/appearance';
import { withLegibleSignals } from 'themes/legibility';
import themeSchema from 'themes/schema';
import useLocalStorage from 'hooks/useLocalStorage/index';
import { applyThemeVariables } from 'themes/css-variables';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { ThemeProvider as SCThemeProvider } from 'styled-components';
import { useTranslation } from 'react-i18next';

const validator = new Validator();

const DEFAULT_THEME_MODE = 'dark';
const DEFAULT_LIGHT_THEME = 'papel';
const DEFAULT_DARK_THEME = 'grafito';

// Helper: Get effective theme ('light' or 'dark') based on storedTheme
const getEffectiveTheme = (storedTheme) => {
  if (storedTheme === 'system') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return storedTheme;
};

// Helper: Apply theme class to root element
const applyThemeToRoot = (theme) => {
  const root = window.document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(theme);
};

// Themes the user imported, read from `<userData>/themes`. A file that no longer validates is left out.
const useUserThemes = () => {
  const [files, setFiles] = useState(window.ipcRenderer ? null : []);

  useEffect(() => {
    if (!window.ipcRenderer) return;
    window.ipcRenderer.invoke('renderer:themes:list')
      .then((list) => setFiles(list.filter(({ file }) => validateThemeFile(file).length === 0)))
      .catch(() => setFiles([]));
  }, []);

  const userThemes = useMemo(
    () => Object.fromEntries((files || []).map(({ id, file }) => [id, { id, name: file.name, mode: file.mode, file, theme: deriveThemeFile(file) }])),
    [files]
  );

  const addUserTheme = async (file, id = themeIdFor(file.name, new Set([...Object.keys(themes), ...Object.keys(userThemes)]))) => {
    await window.ipcRenderer.invoke('renderer:themes:save', id, file);
    setFiles((current) => [...(current || []).filter((entry) => entry.id !== id), { id, file }]);
    return id;
  };

  const removeUserTheme = async (id) => {
    await window.ipcRenderer.invoke('renderer:themes:delete', id);
    setFiles((current) => (current || []).filter((entry) => entry.id !== id));
  };

  return { userThemes, userThemesLoaded: files !== null, addUserTheme, removeUserTheme };
};

export const ThemeContext = createContext();
// `appearance` and `codeFont` are the user's preferences; without them the defaults apply.
export const ThemeProvider = ({ appearance: appearancePreferences, codeFont, windowTranslucent = false, ...props }) => {
  const { t } = useTranslation();
  // A new install starts on Routejay's own themes; whoever ran the app before has these keys saved and keeps them.
  const [storedTheme, setStoredTheme] = useLocalStorage('routejay.theme', DEFAULT_THEME_MODE);
  const [displayedTheme, setDisplayedTheme] = useState(() => getEffectiveTheme(storedTheme));
  const [themeVariantLight, setThemeVariantLight] = useLocalStorage('routejay.themeVariantLight', DEFAULT_LIGHT_THEME);
  const [themeVariantDark, setThemeVariantDark] = useLocalStorage('routejay.themeVariantDark', DEFAULT_DARK_THEME);
  const { userThemes, userThemesLoaded, addUserTheme, removeUserTheme } = useUserThemes();
  const appearance = useMemo(() => normalizeAppearance(appearancePreferences), [appearancePreferences]);
  const getThemeById = useCallback((id) => themes[id] || userThemes[id]?.theme, [userThemes]);

  // Someone who had a theme selected that the app no longer ships keeps it, as a theme of their own.
  const keptRetiredThemes = useRef(new Set());
  useEffect(() => {
    if (!userThemesLoaded || !window.ipcRenderer) return;
    const missing = [...new Set([themeVariantLight, themeVariantDark])]
      .filter((id) => RETIRED_THEME_IDS.includes(id) && !userThemes[id] && !keptRetiredThemes.current.has(id));
    if (!missing.length) return;
    missing.forEach((id) => keptRetiredThemes.current.add(id));
    import('themes/retired')
      .then(({ retiredThemeFile }) => Promise.all(missing.map((id) => addUserTheme(retiredThemeFile(id), id))))
      .catch((error) => console.error('Could not keep a retired theme:', error));
  }, [userThemesLoaded, themeVariantLight, themeVariantDark, userThemes, addUserTheme]);

  // Listen for system theme changes (only affects 'system' mode)
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
    const handleChange = (e) => {
      if (storedTheme !== 'system') return;
      const newTheme = e.matches ? 'light' : 'dark';
      setDisplayedTheme(newTheme);
      applyThemeToRoot(newTheme);
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [storedTheme]);

  // Apply theme when storedTheme changes
  useEffect(() => {
    const effectiveTheme = getEffectiveTheme(storedTheme);
    setDisplayedTheme(effectiveTheme);
    applyThemeToRoot(effectiveTheme);

    if (window.ipcRenderer) {
      const isLight = effectiveTheme === 'light';
      const variantName = isLight ? themeVariantLight : themeVariantDark;
      const rawBg = getThemeById(variantName)?.bg || (isLight ? '#ffffff' : '#1e1e1e');
      // Convert to hex — Electron's backgroundColor only accepts hex colors
      const { red, green, blue } = parseToRgb(rawBg);
      const themeBg = `#${[red, green, blue].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
      window.ipcRenderer.send('renderer:theme-change', storedTheme, themeBg);
    }
  }, [storedTheme, themeVariantLight, themeVariantDark, getThemeById]);

  // storedTheme can have 3 values: 'light', 'dark', 'system'
  // displayedTheme can have 2 values: 'light', 'dark'

  // Compute theme object directly from storedTheme to avoid race conditions
  const baseTheme = useMemo(() => {
    const isLightMode = getEffectiveTheme(storedTheme) === 'light';
    const variantName = isLightMode ? themeVariantLight : themeVariantDark;
    const fallbackTheme = isLightMode ? themes.light : themes.dark;
    const fallbackName = isLightMode ? 'light' : 'dark';

    const selectedTheme = getThemeById(variantName);
    if (!selectedTheme) {
      // Imported themes are still being read at startup; until then a missing one is not an error.
      if (variantName !== fallbackName && userThemesLoaded && !RETIRED_THEME_IDS.includes(variantName)) {
        toast.error(t('APP.THEME_NOT_FOUND_USING_DEFAULT_THEME', { variantName, context: fallbackName.toUpperCase() }), {
          duration: 4000,
          id: `theme-not-found-${variantName}` // Prevent duplicate toasts
        });
      }
      return fallbackTheme;
    }

    // Validate the theme against the schema
    const validationResult = validator.validate(selectedTheme, themeSchema);
    if (!validationResult.valid) {
      const errors = validationResult.errors?.map((e) => e.stack).join(', ') || t('MESSAGES.UNKNOWN_VALIDATION_ERROR');
      console.error(`Theme "${variantName}" validation failed:`, errors);
      toast.error(t('APP.INVALID_THEME_USING_DEFAULT_THEME', { variantName, context: fallbackName.toUpperCase() }), {
        duration: 4000,
        id: `theme-invalid-${variantName}` // Prevent duplicate toasts
      });
      return fallbackTheme;
    }

    return selectedTheme;
  }, [storedTheme, themeVariantLight, themeVariantDark, getThemeById, userThemesLoaded]);

  const legibleTheme = useMemo(() => withLegibleSignals(baseTheme), [baseTheme]);
  const theme = useMemo(
    () => applyAppearanceToTheme(legibleTheme, appearance, { windowTranslucent }),
    [legibleTheme, appearance, windowTranslucent]
  );

  // Before paint, so styles that read `var(--t-…)` never show the previous theme for a frame.
  useLayoutEffect(() => {
    applyThemeVariables(theme);
  }, [theme]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    Object.entries(appearanceVariables(appearance)).forEach(([name, value]) => root.style.setProperty(name, value));
    root.classList.toggle('mosaico', appearance.mosaico);
  }, [appearance]);

  // Fonts load only for an appearance someone has, so a default that is not theirs never fetches one.
  useEffect(() => {
    if (!appearancePreferences) return;
    loadAppearanceFonts(appearance, codeFont).catch((error) => console.error('Could not load a font:', error));
  }, [appearancePreferences, appearance, codeFont]);

  const themeOptions = useMemo(() => {
    const imported = Object.values(userThemes).map(({ id, name, mode }) => ({ id, name, mode, imported: true }));
    return {
      light: [...getLightThemes(), ...imported.filter((option) => option.mode === 'light')],
      dark: [...getDarkThemes(), ...imported.filter((option) => option.mode === 'dark')]
    };
  }, [userThemes]);

  // Selecting it for its mode makes an imported theme visible at once.
  const importTheme = async (file) => {
    const id = await addUserTheme(file);
    if (file.mode === 'light') setThemeVariantLight(id);
    else setThemeVariantDark(id);
    return id;
  };

  const removeTheme = async (id) => {
    if (themeVariantLight === id) setThemeVariantLight(DEFAULT_LIGHT_THEME);
    if (themeVariantDark === id) setThemeVariantDark(DEFAULT_DARK_THEME);
    await removeUserTheme(id);
  };

  const value = {
    theme,
    themeOptions,
    getThemeById,
    importTheme,
    removeTheme,
    storedTheme,
    displayedTheme,
    setStoredTheme,
    themeVariantLight,
    setThemeVariantLight,
    themeVariantDark,
    setThemeVariantDark
  };

  return (
    <ThemeContext.Provider value={value}>
      <SCThemeProvider theme={theme} {...props} />
    </ThemeContext.Provider>
  );
};

// Whether the main process created the window see-through; fixed until the app restarts.
const useWindowTranslucency = () => {
  const [windowTranslucent, setWindowTranslucent] = useState(false);
  useEffect(() => {
    if (!window.ipcRenderer) return;
    window.ipcRenderer.invoke('renderer:get-window-translucency')
      .then((translucent) => setWindowTranslucent(translucent === true))
      .catch(() => setWindowTranslucent(false));
  }, []);
  return windowTranslucent;
};

const LAST_APPEARANCE_KEY = 'routejay.lastAppearance';

const readLastAppearance = () => {
  try {
    return JSON.parse(localStorage.getItem(LAST_APPEARANCE_KEY)) || undefined;
  } catch {
    return undefined;
  }
};

// The preferences reach the renderer after its first paint. Until then the app paints with the appearance
// it applied last time, so the look does not jump at start; with none kept, the defaults apply.
const useLastAppearance = (savedAppearance) => {
  const [lastAppearance] = useState(readLastAppearance);
  useEffect(() => {
    if (savedAppearance) localStorage.setItem(LAST_APPEARANCE_KEY, JSON.stringify(savedAppearance));
  }, [savedAppearance]);
  return savedAppearance || lastAppearance;
};

// The app's provider, which takes the appearance from the saved preferences.
export const AppThemeProvider = (props) => {
  const appearance = useLastAppearance(useSelector((state) => state.app.preferences?.appearance));
  const codeFont = useSelector((state) => state.app.preferences?.font?.codeFont);
  const windowTranslucent = useWindowTranslucency();
  return <ThemeProvider appearance={appearance} codeFont={codeFont} windowTranslucent={windowTranslucent} {...props} />;
};

export const useTheme = () => {
  const context = useContext(ThemeContext);

  if (context === undefined) {
    throw new Error(`useTheme must be used within a ThemeProvider`);
  }

  return context;
};

export default ThemeProvider;
