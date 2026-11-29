import React from 'react';
import get from 'lodash/get';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { savePreferences } from 'providers/ReduxStore/slices/app';
import { SUPPORTED_LANGUAGES } from 'src/i18n';
import { SettingsField } from '../../SettingsLayout';

const Language = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const preferences = useSelector((state) => state.app.preferences);
  const language = get(preferences, 'display.language', 'system');

  const handleChange = (event) => {
    dispatch(savePreferences({
      ...preferences,
      display: {
        ...get(preferences, 'display', {}),
        language: event.target.value
      }
    }));
  };

  return (
    <SettingsField label={t('PREFERENCES.LANGUAGE')} htmlFor="language" hint={t('PREFERENCES.LANGUAGE_HINT')}>
      <select
        id="language"
        name="language"
        className="textbox"
        data-testid="display-language"
        value={language}
        onChange={handleChange}
      >
        <option value="system">{t('PREFERENCES.LANGUAGE_SYSTEM')}</option>
        {SUPPORTED_LANGUAGES.map(({ code, label }) => (
          <option key={code} value={code}>{label}</option>
        ))}
      </select>
    </SettingsField>
  );
};

export default Language;
