import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import { applyLanguage } from 'src/i18n';

/**
 * Keeps the interface language in step with the `display.language` preference ('system' by default) when it
 * changes while the app is open. At startup it is applied as the preferences arrive (`useIpcEvents`).
 */
const useAppLanguage = () => {
  const isLoaded = useSelector((state) => Boolean(state.app.preferences?.display));
  const preference = useSelector((state) => state.app.preferences?.display?.language);

  useEffect(() => {
    if (isLoaded) applyLanguage(preference);
  }, [isLoaded, preference]);
};

export default useAppLanguage;
