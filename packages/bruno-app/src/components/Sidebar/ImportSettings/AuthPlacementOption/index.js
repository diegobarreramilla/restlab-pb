import ToggleSwitch from 'components/ToggleSwitch';
import ImportSettingRow from 'components/Sidebar/ImportSettings/ImportSettingRow';
import { useTranslation } from 'react-i18next';

const AuthPlacementOption = ({ value, onChange, disabled = false }) => {
  const { t } = useTranslation();
  const isCollection = value === 'collection';

  return (
    <ImportSettingRow
      label={t('SIDEBAR.SET_AUTHENTICATION_AT_COLLECTION_LEVEL')}
      info="On import, the spec's security scheme is added to the collection. Operations with a different scheme keep their own auth."
      description={t('SIDEBAR.REQUESTS_AND_FOLDERS_INHERIT_IT_INSTEAD')}
      disabled={disabled}
      isSwitch
    >
      <ToggleSwitch
        isOn={isCollection}
        handleToggle={() => onChange(isCollection ? 'request' : 'collection')}
        size="2xs"
        disabled={disabled}
        data-testid="auth-placement-toggle"
      />
    </ImportSettingRow>
  );
};

export default AuthPlacementOption;
