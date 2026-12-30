import React, { useMemo } from 'react';
import { useSelector } from 'react-redux';
import StyledWrapper from './StyledWrapper';
import { getKeyBindingDisplayTextByOS, getKeyBindingDisplayOS } from 'providers/Hotkeys/keyMappings';
import { useTranslation } from 'react-i18next';

const KEY_BINDING_ACTIONS = [
  { labelKey: 'RESPONSE_PANE.SEND_REQUEST', action: 'sendRequest' },
  { labelKey: 'COMMON.NEW_REQUEST', action: 'newRequest' },
  { labelKey: 'RESPONSE_PANE.EDIT_ENVIRONMENTS', action: 'editEnvironment' }
];

const Placeholder = () => {
  const { t } = useTranslation();
  const os = getKeyBindingDisplayOS();
  const preferences = useSelector((state) => state.app.preferences);
  const isVerticalLayout = preferences?.layout?.responsePaneOrientation === 'vertical';
  const keyBindingActions = useMemo(() => {
    return KEY_BINDING_ACTIONS.map(({ labelKey, action }) => ({
      label: t(labelKey),
      action,
      shortcut: getKeyBindingDisplayTextByOS(action, preferences?.keyBindings, os)
    }));
  }, [preferences?.keyBindings, os, t]);

  return (
    <StyledWrapper
      className={isVerticalLayout ? 'vertical-layout' : ''}
      data-testid="response-pane-shortcut-placeholder"
    >
      <h2>{t('RESPONSE_PANE.NOTHING_YET')}</h2>
      {keyBindingActions.map(({ label, action, shortcut }) => (
        <div key={action} className="shortcut">
          <span data-testid={`response-placeholder-shortcut-label-${action}`}>{label}</span>
          <span className="shortcut-keys" data-testid={`response-placeholder-shortcut-value-${action}`}>{shortcut}</span>
        </div>
      ))}
    </StyledWrapper>
  );
};

export default Placeholder;
