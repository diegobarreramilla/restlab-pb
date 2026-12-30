import { createContext, useContext } from 'react';
import { useSelector } from 'react-redux';
import { selectActiveTabUid, selectTabByUid } from 'src/selectors/tab';

// Set around each pane while the work area is split. A pane shows its own tab; only the focused pane's
// tab is the app's active tab, and only the focused pane binds keyboard shortcuts.
export const PaneTabContext = createContext(null);

export const usePaneTabUid = () => {
  const pane = useContext(PaneTabContext);
  const activeTabUid = useSelector(selectActiveTabUid);
  return pane ? pane.tabUid : activeTabUid;
};

export const usePaneTab = () => {
  const tabUid = usePaneTabUid();
  return useSelector((state) => selectTabByUid(state, tabUid));
};

export const useIsFocusedPane = () => {
  const pane = useContext(PaneTabContext);
  return !pane || pane.focused;
};
