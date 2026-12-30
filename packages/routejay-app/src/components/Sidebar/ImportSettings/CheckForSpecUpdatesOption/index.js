import ToggleSwitch from 'components/ToggleSwitch';
import ImportSettingRow from 'components/Sidebar/ImportSettings/ImportSettingRow';
import { useTranslation } from 'react-i18next';

const CheckForSpecUpdatesOption = ({ checked, onChange, disabled = false, showSwagger2Note = false, testId, descriptionTestId, className }) => {
  const { t } = useTranslation();
  return (
    <ImportSettingRow
      className={className}
      label={t('SIDEBAR.CHECK_FOR_SPEC_UPDATES')}
      description={showSwagger2Note
        ? t('SIDEBAR.OPENAPI_SYNC_IS_NOT_SUPPORTED_FOR')
        : t('SIDEBAR.STAY_NOTIFIED_OF_SPEC_CHANGES_AND')}
      descriptionTestId={descriptionTestId}
      disabled={disabled}
      isSwitch
    >
      <ToggleSwitch isOn={checked} handleToggle={() => onChange(!checked)} disabled={disabled} size="2xs" data-testid={testId} />
    </ImportSettingRow>
  );
};

export default CheckForSpecUpdatesOption;
