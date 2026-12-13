import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Mousetrap from 'mousetrap';
import { useSelector, useDispatch, useStore } from 'react-redux';
import GlobalSearchModal from 'components/GlobalSearchModal';
import SaveRequestsModal from 'providers/App/ConfirmAppClose/SaveRequestsModal';
import { COMMANDS, findCommand } from 'src/commands';
import { getKeyBindingsForActionAllOS } from './keyMappings';

export const HotkeysContext = React.createContext();

export const HotkeysProvider = (props) => {
  const dispatch = useDispatch();
  const store = useStore();
  const userKeyBindings = useSelector((state) => state.app.preferences?.keyBindings);
  const keybindingsEnabled = useSelector((state) => state.app.preferences?.keybindingsEnabled !== false);
  const [showGlobalSearchModal, setShowGlobalSearchModal] = useState(false);
  const [tabUidsToClose, setTabUidsToClose] = useState([]);

  const context = useMemo(() => ({
    getState: store.getState,
    dispatch,
    ui: {
      openSearch: () => setShowGlobalSearchModal(true),
      closeTabs: setTabUidsToClose
    }
  }), [store, dispatch]);

  const runCommand = useCallback((id) => findCommand(id).run(context), [context]);

  useEffect(() => {
    if (!keybindingsEnabled) return;
    const boundCombos = [];
    for (const command of COMMANDS) {
      for (const action of command.keyBindings || []) {
        const combos = getKeyBindingsForActionAllOS(action, userKeyBindings);
        if (!combos) continue;
        // Mousetrap stops the event when the handler returns false.
        Mousetrap.bind(combos, () => (command.run(context) === false ? undefined : false));
        boundCombos.push(combos);
      }
    }
    return () => boundCombos.forEach((combos) => Mousetrap.unbind(combos));
  }, [context, userKeyBindings, keybindingsEnabled]);

  const value = useMemo(() => ({ runCommand }), [runCommand]);

  return (
    <HotkeysContext.Provider {...props} value={value}>
      {showGlobalSearchModal && (
        <GlobalSearchModal isOpen={showGlobalSearchModal} onClose={() => setShowGlobalSearchModal(false)} onRunCommand={runCommand} />
      )}
      {tabUidsToClose.length > 0 && (
        <SaveRequestsModal forceCloseTabs={true} tabUidsToClose={tabUidsToClose} onClose={() => setTabUidsToClose([])} />
      )}
      <div>{props.children}</div>
    </HotkeysContext.Provider>
  );
};

export const useHotkeys = () => {
  const context = React.useContext(HotkeysContext);

  if (!context) {
    throw new Error(`useHotkeys must be used within a HotkeysProvider`);
  }

  return context;
};

export default HotkeysProvider;
