import { useContext, useEffect } from 'react';
import { useSelector, shallowEqual } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { MODULES, MODULE_COMMANDS, getActiveModule, isCommandAvailable } from 'src/commands';
import { HotkeysContext } from 'providers/Hotkeys';
import { preloadModuleScreens } from 'components/ModuleScreens';
import useKeybindingDisplayText from 'hooks/useKeybindingDisplayText';
import { MODULE_FACTS } from './facts';
import DriftNotice from './DriftNotice';
import StyledWrapper from './StyledWrapper';

/**
 * The modules of the open collection: a list at the top of the sidebar, each with what it has to say, or a row in the
 * title bar (`inline`) while the sidebar is hidden.
 */
const ModuleList = ({ collection, inline = false }) => {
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
    <StyledWrapper className={inline ? 'inline' : ''} aria-label={t('MODULES.NAV')} data-testid="module-nav">
      {commands.map((command) => {
        const isActive = command.module === activeModule;
        const shortcut = shortcutText(command.keyBindings[0]);
        const Fact = !inline && collection && MODULE_FACTS[command.module];
        return (
          <div key={command.id} className="module-row">
            <button
              type="button"
              className={isActive ? 'module active' : 'module'}
              aria-current={isActive ? 'page' : undefined}
              title={shortcut ? `${t(command.label)} (${shortcut})` : t(command.label)}
              onClick={() => runCommand(command.id)}
              data-testid={`module-nav-${command.module}`}
            >
              <span className="module-name">{t(MODULES[command.module])}</span>
              {Fact && <span className="module-fact" data-testid={`module-fact-${command.module}`}><Fact collection={collection} /></span>}
            </button>
            {!inline && collection && command.module === 'requests' && <DriftNotice collection={collection} />}
          </div>
        );
      })}
    </StyledWrapper>
  );
};

export default ModuleList;
