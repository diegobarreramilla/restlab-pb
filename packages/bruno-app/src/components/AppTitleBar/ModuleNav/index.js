import React, { useContext, useEffect } from 'react';
import { useSelector, shallowEqual } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { MODULES, MODULE_COMMANDS, getActiveModule, isCommandAvailable } from 'src/commands';
import { HotkeysContext } from 'providers/Hotkeys';
import { preloadModuleScreens } from 'components/RequestTabPanel/moduleScreens';
import useKeybindingDisplayText from 'hooks/useKeybindingDisplayText';
import StyledWrapper from './StyledWrapper';

const ModuleNav = () => {
  const { t } = useTranslation();
  const { runCommand } = useContext(HotkeysContext);
  const shortcutText = useKeybindingDisplayText();
  const activeModule = useSelector(getActiveModule);
  const commands = useSelector(
    (state) => MODULE_COMMANDS.filter((command) => isCommandAvailable(command, state)),
    shallowEqual
  );

  useEffect(() => {
    const idleCallback = requestIdleCallback(preloadModuleScreens);
    return () => cancelIdleCallback(idleCallback);
  }, []);

  return (
    <StyledWrapper aria-label={t('MODULES.NAV')} data-testid="module-nav">
      {commands.map((command) => {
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
            {t(MODULES[command.module])}
          </button>
        );
      })}
    </StyledWrapper>
  );
};

export default ModuleNav;
