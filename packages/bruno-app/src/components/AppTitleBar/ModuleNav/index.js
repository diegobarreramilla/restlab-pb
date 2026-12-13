import React, { useContext } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { MODULES, MODULE_COMMANDS, getActiveModule } from 'src/commands';
import { HotkeysContext } from 'providers/Hotkeys';
import useKeybindingDisplayText from 'hooks/useKeybindingDisplayText';
import StyledWrapper from './StyledWrapper';

const ModuleNav = () => {
  const { t } = useTranslation();
  const { runCommand } = useContext(HotkeysContext);
  const shortcutText = useKeybindingDisplayText();
  const activeModule = useSelector(getActiveModule);

  return (
    <StyledWrapper aria-label={t('MODULES.NAV')} data-testid="module-nav">
      {MODULE_COMMANDS.map((command, index) => {
        const isActive = command.module === activeModule;
        const shortcut = shortcutText(command.keyBindings[0]);
        return (
          <button
            key={command.id}
            type="button"
            className={isActive ? 'module active' : 'module'}
            aria-current={isActive ? 'page' : undefined}
            title={shortcut ? `${t(command.label)} (${shortcut})` : t(command.label)}
            onClick={() => runCommand(command.id)}
            data-testid={`module-nav-${command.module}`}
          >
            <span className="module-number">{index + 1}</span>
            {t(MODULES[command.module])}
          </button>
        );
      })}
    </StyledWrapper>
  );
};

export default ModuleNav;
