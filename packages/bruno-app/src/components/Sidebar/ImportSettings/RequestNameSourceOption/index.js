import { REQUEST_NAME_SOURCES } from '@usebruno/common';
import ImportSettingRow from 'components/Sidebar/ImportSettings/ImportSettingRow';
import ImportSettingDropdown from 'components/Sidebar/ImportSettings/ImportSettingDropdown';
import { APP_NAME } from 'utils/branding';
import { useTranslation } from 'react-i18next';

// operationId is the OpenAPI field's own name and reads the same in every language
const requestNameSourceLabelKeys = {
  summary: 'SIDEBAR.SUMMARY',
  description: 'COMMON.DESCRIPTION',
  path: 'COMMON.PATH'
};

const RequestNameSourceOption = ({ value, onChange, disabled = false }) => {
  const { t } = useTranslation();
  return (
    <ImportSettingRow
      label={t('SIDEBAR.NAMING_REQUESTS')}
      info={t('SIDEBAR.REQUEST_NAME_FALLBACK', { APP_NAME })}
      description={t('SIDEBAR.HOW_REQUESTS_IN_THE_GENERATED_COLLECTION')}
      disabled={disabled}
    >
      <ImportSettingDropdown options={REQUEST_NAME_SOURCES.map((source) => ({ value: source, label: requestNameSourceLabelKeys[source] ? t(requestNameSourceLabelKeys[source]) : source }))} value={value} onChange={onChange} testId="request-name-source" disabled={disabled} />
    </ImportSettingRow>
  );
};

export default RequestNameSourceOption;
