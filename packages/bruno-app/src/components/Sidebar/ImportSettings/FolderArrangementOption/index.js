import ImportSettingRow from 'components/Sidebar/ImportSettings/ImportSettingRow';
import ImportSettingDropdown from 'components/Sidebar/ImportSettings/ImportSettingDropdown';
import { useTranslation } from 'react-i18next';

const folderArrangementOptions = [
  { value: 'tags', labelKey: 'COMMON.TAGS' },
  { value: 'path', labelKey: 'SIDEBAR.PATHS' }
];

const FolderArrangementOption = ({ value, onChange, disabled = false, className }) => {
  const { t } = useTranslation();
  return (
    <ImportSettingRow
      className={className}
      label={t('SIDEBAR.FOLDER_ARRANGEMENT')}
      description={t('SIDEBAR.SELECT_WHETHER_TO_CREATE_FOLDERS_ACCORDING')}
      disabled={disabled}
    >
      <ImportSettingDropdown options={folderArrangementOptions.map(({ labelKey, ...option }) => ({ ...option, label: t(labelKey) }))} value={value} onChange={onChange} testId="grouping" disabled={disabled} />
    </ImportSettingRow>
  );
};

export default FolderArrangementOption;
