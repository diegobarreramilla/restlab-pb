import React from 'react';
import MenuDropdown from 'ui/MenuDropdown';
import { cursorAnchorStyle } from 'utils/common/cursorAnchor';
import { useTranslation } from 'react-i18next';

const SetAsVariableMenu = ({ selection, onNewVariable, onClose }) => {
  const { t } = useTranslation();
  return (
    <MenuDropdown
      items={[{ id: 'new', label: t('REQUEST_PANE.SET_AS_VARIABLE'), onClick: onNewVariable }]}
      placement="bottom-start"
      opened={true}
      onChange={(isOpen) => !isOpen && onClose()}
      appendTo={document.body}
      data-testid="set-as-variable-menu"
    >
      <div style={cursorAnchorStyle(selection)} />
    </MenuDropdown>
  );
};

export default SetAsVariableMenu;
