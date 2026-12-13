import find from 'lodash/find';
import toast from 'react-hot-toast';
import { v4 as uuid } from 'uuid';
import {
  findCollectionByUid,
  findItemInCollection,
  flattenItems,
  isItemARequest,
  hasRequestChanges,
  findEnvironmentInCollection
} from 'utils/collections';
import { addTab, focusTab, reorderTabs } from 'providers/ReduxStore/slices/tabs';
import { updateSettingsSelectedTab } from 'providers/ReduxStore/slices/collections';
import {
  saveMultipleRequests,
  saveMultipleCollections,
  saveMultipleFolders,
  saveEnvironment,
  reopenClosedTab
} from 'providers/ReduxStore/slices/collections/actions';
import { toggleSidebarCollapse, savePreferences } from 'providers/ReduxStore/slices/app';
import { setLocalStorageValue, SIDEBAR_COLLAPSED_KEY } from 'utils/common/localStorage';
import { openDevtoolsAndSwitchToTerminal } from 'utils/terminal';
import { isEnvironmentValidationError } from 'utils/environments';

// Every action the app offers from the keyboard, the command palette or the module bar is a command here, so a
// shortcut, a palette entry and a button always do the same thing. A command reads the store when it runs, not
// when it is bound. `keyBindings` name its entries in providers/Hotkeys/keyMappings, the first one shown beside it;
// `run` returning false lets the key event through to the focused element.

export const MODULES = {
  requests: 'MODULES.REQUESTS',
  environments: 'MODULES.ENVIRONMENTS',
  specification: 'MODULES.SPECIFICATION',
  runner: 'MODULES.RUNNER',
  git: 'MODULES.GIT',
  general: 'MODULES.GENERAL'
};

const REQUEST_TAB_TYPES = ['http-request', 'graphql-request', 'grpc-request', 'ws-request'];

const MODULE_BY_TAB_TYPE = {
  'environment-settings': 'environments',
  'global-environment-settings': 'environments',
  'openapi-sync': 'specification',
  'openapi-spec': 'specification',
  'api-spec': 'specification',
  'collection-runner': 'runner'
};

const getActiveTab = (state) => find(state.tabs.tabs, (tab) => tab.uid === state.tabs.activeTabUid);

const getActiveCollection = (state) => {
  const activeTab = getActiveTab(state);
  return activeTab ? findCollectionByUid(state.collections.collections, activeTab.collectionUid) : undefined;
};

const getCollectionTabs = (state) => {
  const activeTab = getActiveTab(state);
  return activeTab ? state.tabs.tabs.filter((tab) => tab.collectionUid === activeTab.collectionUid) : [];
};

const getActiveWorkspace = (state) => {
  const { workspaces, activeWorkspaceUid } = state.workspaces;
  return find(workspaces, (workspace) => workspace.uid === activeWorkspaceUid);
};

export const getActiveModule = (state) => {
  const activeTab = getActiveTab(state);
  if (!activeTab) return null;
  if (REQUEST_TAB_TYPES.includes(activeTab.type)) return 'requests';
  if (activeTab.type === 'collection-settings') {
    const collection = getActiveCollection(state);
    return collection?.settingsSelectedTab === 'git' ? 'git' : null;
  }
  return MODULE_BY_TAB_TYPE[activeTab.type] || null;
};

const focusCollectionTab = (getState, dispatch, pick) => {
  const tab = pick(getCollectionTabs(getState()));
  if (tab) dispatch(focusTab({ uid: tab.uid }));
};

const moveActiveTab = (getState, dispatch, offset) => {
  const state = getState();
  const collectionTabs = getCollectionTabs(state);
  const target = collectionTabs[collectionTabs.findIndex((tab) => tab.uid === state.tabs.activeTabUid) + offset];
  if (target && collectionTabs.some((tab) => tab.uid === state.tabs.activeTabUid)) {
    dispatch(reorderTabs({ sourceUid: state.tabs.activeTabUid, targetUid: target.uid }));
  }
};

const cycleActiveTab = (getState, dispatch, offset) => {
  const state = getState();
  const collectionTabs = getCollectionTabs(state);
  if (!collectionTabs.length) return;
  const currentIndex = collectionTabs.findIndex((tab) => tab.uid === state.tabs.activeTabUid);
  const nextIndex = (currentIndex + offset + collectionTabs.length) % collectionTabs.length;
  dispatch(focusTab({ uid: collectionTabs[nextIndex].uid }));
};

const openCollectionTab = (type, tabUid = () => uuid()) => ({ getState, dispatch }) => {
  const collection = getActiveCollection(getState());
  if (collection) {
    dispatch(addTab({ uid: tabUid(collection), collectionUid: collection.uid, type }));
  }
};

const saveAllTabs = ({ getState, dispatch }) => {
  const collection = getActiveCollection(getState());
  if (!collection) return;
  const collectionUid = collection.uid;

  if (collection.environmentsDraft) {
    const { environmentUid, variables } = collection.environmentsDraft;
    if (findEnvironmentInCollection(collection, environmentUid) && variables) {
      dispatch(saveEnvironment(variables, environmentUid, collectionUid)).catch((err) =>
        toast.error(isEnvironmentValidationError(err) ? err.message : 'Failed to save environment')
      );
    }
  }

  const items = flattenItems(collection.items);
  const requestDrafts = items
    .filter((item) => isItemARequest(item) && hasRequestChanges(item))
    .map((item) => ({ ...item, collectionUid }));
  const folderDrafts = items
    .filter((item) => item.type === 'folder' && item.draft)
    .map((folder) => ({ folderUid: folder.uid, collectionUid }));

  if (collection.draft) {
    dispatch(saveMultipleCollections([{ collectionUid }]));
  }
  if (folderDrafts.length) {
    dispatch(saveMultipleFolders(folderDrafts));
  }
  if (requestDrafts.length) {
    dispatch(saveMultipleRequests(requestDrafts));
  }
};

// focusedSidebarPath: null when the sidebar has no focus, '' when a request has it, a path for a folder or collection.
const openTerminal = ({ getState, dispatch }) => {
  const state = getState();
  const { focusedSidebarPath } = state.app;
  if (focusedSidebarPath) {
    openDevtoolsAndSwitchToTerminal(dispatch, focusedSidebarPath);
    return;
  }
  if (focusedSidebarPath === '') return;

  const activeTab = getActiveTab(state);
  const collection = getActiveCollection(state);
  if (activeTab?.type === 'collection-settings' && collection?.pathname) {
    openDevtoolsAndSwitchToTerminal(dispatch, collection.pathname);
    return;
  }
  if (activeTab?.type === 'folder-settings' && collection) {
    const folder = findItemInCollection(collection, activeTab.uid);
    if (folder?.pathname) {
      openDevtoolsAndSwitchToTerminal(dispatch, folder.pathname);
      return;
    }
  }

  const workspace = getActiveWorkspace(state);
  if (workspace?.pathname) {
    openDevtoolsAndSwitchToTerminal(dispatch, workspace.pathname);
  }
};

const tabAtPosition = (position) => ({
  id: `tabs.position${position}`,
  module: 'requests',
  keyBindings: [`switchToTab${position}`],
  inPalette: false,
  run: ({ getState, dispatch }) => focusCollectionTab(getState, dispatch, (tabs) => tabs[position - 1])
});

export const MODULE_COMMANDS = [
  {
    id: 'modules.requests',
    module: 'requests',
    label: 'COMMANDS.SHOW_REQUESTS',
    keyBindings: ['showModule1'],
    run: ({ getState, dispatch }) => focusCollectionTab(getState, dispatch, (tabs) =>
      tabs.filter((tab) => REQUEST_TAB_TYPES.includes(tab.type)).pop()
    )
  },
  {
    id: 'modules.environments',
    module: 'environments',
    label: 'COMMANDS.SHOW_ENVIRONMENTS',
    keyBindings: ['showModule2', 'editEnvironment'],
    run: openCollectionTab('environment-settings', (collection) => `${collection.uid}-environment-settings`)
  },
  {
    id: 'modules.specification',
    module: 'specification',
    label: 'COMMANDS.SHOW_SPECIFICATION',
    keyBindings: ['showModule3'],
    run: openCollectionTab('openapi-sync')
  },
  {
    id: 'modules.runner',
    module: 'runner',
    label: 'COMMANDS.SHOW_RUNNER',
    keyBindings: ['showModule4'],
    run: openCollectionTab('collection-runner')
  },
  {
    id: 'modules.git',
    module: 'git',
    label: 'COMMANDS.SHOW_GIT',
    keyBindings: ['showModule5'],
    run: ({ getState, dispatch }) => {
      const collection = getActiveCollection(getState());
      if (!collection) return;
      dispatch(updateSettingsSelectedTab({ collectionUid: collection.uid, tab: 'git' }));
      dispatch(addTab({ uid: collection.uid, collectionUid: collection.uid, type: 'collection-settings' }));
    }
  }
];

export const COMMANDS = [
  ...MODULE_COMMANDS,
  {
    id: 'search.open',
    module: 'general',
    keyBindings: ['globalSearch'],
    inPalette: false,
    run: ({ ui }) => ui.openSearch()
  },
  {
    id: 'tabs.previous',
    module: 'requests',
    label: 'COMMANDS.PREVIOUS_TAB',
    keyBindings: ['switchToPreviousTab'],
    run: ({ getState, dispatch }) => cycleActiveTab(getState, dispatch, -1)
  },
  {
    id: 'tabs.next',
    module: 'requests',
    label: 'COMMANDS.NEXT_TAB',
    keyBindings: ['switchToNextTab'],
    run: ({ getState, dispatch }) => cycleActiveTab(getState, dispatch, 1)
  },
  ...[1, 2, 3, 4, 5, 6, 7, 8].map(tabAtPosition),
  {
    id: 'tabs.last',
    module: 'requests',
    label: 'COMMANDS.LAST_TAB',
    keyBindings: ['switchToLastTab'],
    run: ({ getState, dispatch }) => focusCollectionTab(getState, dispatch, (tabs) => tabs[tabs.length - 1])
  },
  {
    id: 'tabs.moveLeft',
    module: 'requests',
    label: 'COMMANDS.MOVE_TAB_LEFT',
    keyBindings: ['moveTabLeft'],
    run: ({ getState, dispatch }) => moveActiveTab(getState, dispatch, -1)
  },
  {
    id: 'tabs.moveRight',
    module: 'requests',
    label: 'COMMANDS.MOVE_TAB_RIGHT',
    keyBindings: ['moveTabRight'],
    run: ({ getState, dispatch }) => moveActiveTab(getState, dispatch, 1)
  },
  {
    id: 'tabs.closeAll',
    module: 'requests',
    label: 'COMMANDS.CLOSE_ALL_TABS',
    keyBindings: ['closeAllTabs'],
    run: ({ getState, ui }) => {
      const tabUids = getCollectionTabs(getState()).map((tab) => tab.uid);
      if (tabUids.length) ui.closeTabs(tabUids);
    }
  },
  {
    id: 'tabs.reopenClosed',
    module: 'requests',
    label: 'COMMANDS.REOPEN_CLOSED_TAB',
    keyBindings: ['reopenLastClosedTab'],
    run: ({ getState, dispatch }) => {
      const collectionUid = getActiveTab(getState())?.collectionUid;
      dispatch(reopenClosedTab(collectionUid ? { collectionUid } : {}));
    }
  },
  {
    id: 'tabs.saveAll',
    module: 'requests',
    label: 'COMMANDS.SAVE_ALL_TABS',
    keyBindings: ['saveAllTabs'],
    run: saveAllTabs
  },
  {
    id: 'view.toggleSidebar',
    module: 'general',
    label: 'COMMANDS.TOGGLE_SIDEBAR',
    keyBindings: ['collapseSidebar'],
    run: ({ getState, dispatch }) => {
      const collapsed = getState().app.sidebarCollapsed;
      dispatch(toggleSidebarCollapse());
      setLocalStorageValue(SIDEBAR_COLLAPSED_KEY, !collapsed);
    }
  },
  {
    id: 'view.changeLayout',
    module: 'requests',
    label: 'COMMANDS.CHANGE_LAYOUT',
    keyBindings: ['changeLayout'],
    run: ({ getState, dispatch }) => {
      const { preferences } = getState().app;
      const orientation = preferences?.layout?.responsePaneOrientation || 'horizontal';
      dispatch(savePreferences({
        ...preferences,
        layout: { ...preferences?.layout, responsePaneOrientation: orientation === 'horizontal' ? 'vertical' : 'horizontal' }
      }));
    }
  },
  {
    id: 'terminal.open',
    module: 'general',
    label: 'COMMANDS.OPEN_TERMINAL',
    keyBindings: ['openTerminal'],
    run: openTerminal
  },
  {
    id: 'preferences.open',
    module: 'general',
    label: 'COMMANDS.OPEN_PREFERENCES',
    keyBindings: ['openPreferences'],
    run: ({ getState, dispatch }) => {
      const state = getState();
      const collectionUid = getActiveTab(state)?.collectionUid || getActiveWorkspace(state)?.scratchCollectionUid;
      dispatch(addTab({ type: 'preferences', uid: collectionUid ? `${collectionUid}-preferences` : 'preferences', collectionUid }));
    }
  },
  {
    id: 'editor.triggerAutocomplete',
    module: 'requests',
    keyBindings: ['triggerAutocomplete'],
    inPalette: false,
    run: () => {
      const cm = document.activeElement?.closest('.CodeMirror')?.CodeMirror;
      if (!cm?.brunoTriggerAutocomplete) return false;
      cm.brunoTriggerAutocomplete();
    }
  },
  {
    id: 'view.zoomIn',
    module: 'general',
    label: 'COMMANDS.ZOOM_IN',
    keyBindings: ['zoomIn'],
    run: () => window.ipcRenderer?.invoke('renderer:zoom-in')
  },
  {
    id: 'view.zoomOut',
    module: 'general',
    label: 'COMMANDS.ZOOM_OUT',
    keyBindings: ['zoomOut'],
    run: () => window.ipcRenderer?.invoke('renderer:zoom-out')
  },
  {
    id: 'view.resetZoom',
    module: 'general',
    label: 'COMMANDS.RESET_ZOOM',
    keyBindings: ['resetZoom'],
    run: () => window.ipcRenderer?.invoke('renderer:reset-zoom')
  },
  {
    id: 'app.quit',
    module: 'general',
    label: 'COMMANDS.QUIT',
    keyBindings: ['closeBruno'],
    run: () => window.close()
  }
];

export const PALETTE_COMMANDS = COMMANDS.filter((command) => command.inPalette !== false);

export const findCommand = (id) => find(COMMANDS, (command) => command.id === id);
