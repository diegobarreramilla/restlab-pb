import React, { useMemo } from 'react';
import { IconCaretDown, IconForms, IconBraces, IconCode, IconFileText, IconDatabase, IconFile, IconX } from '@tabler/icons';
import { useTranslation } from 'react-i18next';
import MenuDropdown from 'ui/MenuDropdown';
import { humanizeRequestBodyMode } from 'utils/collections';
import StyledWrapper from './StyledWrapper';

const DEFAULT_MODES = [
  {
    nameKey: 'REQUEST_PANE.BODY_GROUP_FORM',
    options: [
      { id: 'multipartForm', labelKey: 'REQUEST_PANE.MULTIPART_FORM', leftSection: IconForms },
      { id: 'formUrlEncoded', labelKey: 'REQUEST_PANE.FORM_URL_ENCODED', leftSection: IconForms }
    ]
  },
  {
    nameKey: 'REQUEST_PANE.BODY_GROUP_RAW',
    options: [
      { id: 'json', label: 'JSON', leftSection: IconBraces },
      { id: 'xml', label: 'XML', leftSection: IconCode },
      { id: 'text', labelKey: 'REQUEST_PANE.TEXT', leftSection: IconFileText },
      { id: 'sparql', label: 'SPARQL', leftSection: IconDatabase }
    ]
  },
  {
    nameKey: 'REQUEST_PANE.BODY_GROUP_OTHER',
    options: [
      { id: 'file', labelKey: 'REQUEST_PANE.FILE_BINARY', leftSection: IconFile },
      { id: 'none', labelKey: 'COMMON.NO_BODY', leftSection: IconX }
    ]
  }
];

const BodyModeSelector = ({
  currentMode,
  onModeChange,
  modes = DEFAULT_MODES,
  disabled = false,
  className = '',
  wrapperClassName = '',
  placement = 'bottom-end',
  'data-testid': testId
}) => {
  const { t } = useTranslation();
  const menuItems = useMemo(() => {
    return modes.map((group) => ({
      ...group,
      name: group.nameKey ? t(group.nameKey) : group.name,
      options: group.options.map((option) => ({
        ...option,
        label: option.labelKey ? t(option.labelKey) : option.label,
        onClick: () => onModeChange(option.id)
      }))
    }));
  }, [modes, onModeChange, t]);

  return (
    <StyledWrapper className={wrapperClassName}>
      <div className={`inline-flex items-center body-mode-selector ${disabled ? 'cursor-default' : 'cursor-pointer'}`}>
        <MenuDropdown
          items={menuItems}
          placement={placement}
          disabled={disabled}
          className={className}
          selectedItemId={currentMode}
          showGroupDividers={false}
          groupStyle="select"
          data-testid={testId}
        >
          <div className="flex items-center justify-center pl-3 py-1 select-none selected-body-mode">
            {humanizeRequestBodyMode(currentMode)}
            {' '}
            <IconCaretDown className="caret ml-2" size={14} strokeWidth={2} />
          </div>
        </MenuDropdown>
      </div>
    </StyledWrapper>
  );
};

export default BodyModeSelector;
