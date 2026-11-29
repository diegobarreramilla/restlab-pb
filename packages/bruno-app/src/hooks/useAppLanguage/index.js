import { useEffect } from 'react';
import { useSelector } from 'react-redux';
import i18n, { resolveLanguage } from 'src/i18n';

/**
 * Keeps the interface language in step with the `display.language` preference ('system' by default).
 * i18next lives outside React, so changing it is a side effect of the preference changing.
 */
const useAppLanguage = () => {
  const preference = useSelector((state) => state.app.preferences?.display?.language);
  const language = resolveLanguage(preference);

  useEffect(() => {
    if (i18n.language !== language) {
      i18n.changeLanguage(language);
    }
  }, [language]);
};

export default useAppLanguage;
