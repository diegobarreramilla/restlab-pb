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
import { addTab, focusTab, reorderTabs, splitWorkArea, focusOtherPane, closeSplit } from 'providers/ReduxStore/slices/tabs';
import { selectSplit } from 'src/selectors/tab';
import { updateSettingsSelectedTab, toggleCollectionFileMode } from 'providers/ReduxStore/slices/collections';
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
import { BETA_FEATURES } from 'utils/beta-features';
import { resolveMockServerInstance, openMockServerDashboard } from 'utils/mock-server/mock-server-instances';
import i18n from 'src/i18n';

// Every action the app offers from the keyboard, the command palette or the module bar is a command here, so a
// shortcut, a palette entry and a button always do the same thing. A command reads the store when it runs, not
// when it is bound. `keyBindings` name its entries in providers/Hotkeys/keyMappings, the first one shown beside it;
// `run` returning false lets the key event through to the focused element. A command with `isAvailable` is hidden
// from the module bar and the palette, and its keys pass through, while that returns false.

export const MODULES = {
  requests: 'MODULES.REQUESTS',
  journey: 'MODULES.JOURNEY',
  environments: 'MODULES.ENVIRONMENTS',
  specification: 'MODULES.SPECIFICATION',
  simulator: 'MODULES.SIMULATOR',
  runner: 'MODULES.RUNNER',
  git: 'MODULES.GIT',
  apps: 'MODULES.APPS',
  general: 'MODULES.GENERAL'
};

const REQUEST_TAB_TYPES = ['http-request', 'graphql-request', 'grpc-request', 'ws-request'];

const MODULE_BY_TAB_TYPE = {
  'journey': 'journey',
  'environment-settings': 'environments',
  'global-environment-settings': 'environments',
  'openapi-sync': 'specification',
  'openapi-spec': 'specification',
  'api-spec': 'specification',
  'mock-server': 'simulator',
  'mock-response': 'simulator',
  'collection-runner': 'runner',
  'app': 'apps'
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

// Moves the focus to the other pane when it lies in that direction; otherwise the key goes through.
const focusPaneTowards = (orientation, otherFirst) => ({ getState, dispatch }) => {
  const split = selectSplit(getState());
  if (!split || split.orientation !== orientation || split.otherFirst !== otherFirst) return false;
  dispatch(focusOtherPane());
};

const containsApp = (items = []) => items.some((item) => item.type === 'app' || containsApp(item.items));

// The module bar asks on every store update; the items array keeps its identity until the collection changes.
const appItemByItems = new WeakMap();
const hasAppItem = (items) => {
  if (!items) return false;
  if (!appItemByItems.has(items)) appItemByItems.set(items, containsApp(items));
  return appItemByItems.get(items);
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
        toast.error(isEnvironmentValidationError(err) ? err.message : i18n.t('COMMANDS.FAILED_TO_SAVE_ENVIRONMENT'))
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
    id: 'modules.journey',
    module: 'journey',
    label: 'COMMANDS.SHOW_JOURNEY',
    keyBindings: ['showModule8'],
    run: openCollectionTab('journey', (collection) => `${collection.uid}-journey`)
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
    id: 'modules.simulator',
    module: 'simulator',
    label: 'COMMANDS.SHOW_SIMULATOR',
    keyBindings: ['showModule4'],
    isAvailable: (state) => Boolean(state.app.preferences?.beta?.[BETA_FEATURES.MOCK_SERVER]),
    run: ({ getState, dispatch, ui }) => {
      const state = getState();
      const collection = getActiveCollection(state);
      if (!collection) return;
      const instance = resolveMockServerInstance(state, { collectionUid: collection.uid });
      if (instance) {
        dispatch(openMockServerDashboard(instance, collection.uid));
      } else {
        ui.createMockServer(collection.uid);
      }
    }
  },
  {
    id: 'modules.runner',
    module: 'runner',
    label: 'COMMANDS.SHOW_RUNNER',
    keyBindings: ['showModule5'],
    run: openCollectionTab('collection-runner')
  },
  {
    id: 'modules.git',
    module: 'git',
    label: 'COMMANDS.SHOW_GIT',
    keyBindings: ['showModule6'],
    run: ({ getState, dispatch }) => {
      const collection = getActiveCollection(getState());
      if (!collection) return;
      dispatch(updateSettingsSelectedTab({ collectionUid: collection.uid, tab: 'git' }));
      dispatch(addTab({ uid: collection.uid, collectionUid: collection.uid, type: 'collection-settings' }));
    }
  },
  {
    id: 'modules.apps',
    module: 'apps',
    label: 'COMMANDS.SHOW_APPS',
    keyBindings: ['showModule7'],
    isAvailable: (state) => hasAppItem(getActiveCollection(state)?.items),
    run: ({ getState, dispatch }) => {
      const state = getState();
      const collection = getActiveCollection(state);
      if (!collection) return;
      const appTab = getCollectionTabs(state).filter((tab) => tab.type === 'app').pop();
      if (appTab) {
        dispatch(focusTab({ uid: appTab.uid }));
        return;
      }
      const app = flattenItems(collection.items).find((item) => item.type === 'app');
      dispatch(addTab({ uid: app.uid, collectionUid: collection.uid, type: 'app', pathname: app.pathname }));
    }
  }
];

export const COMMANDS = [
  ...MODULE_COMMANDS,
  {
    id: 'collection.variables',
    module: 'requests',
    label: 'COMMANDS.SHOW_VARIABLES',
    run: openCollectionTab('variables')
  },
  {
    id: 'collection.toggleFileMode',
    module: 'requests',
    label: 'COMMANDS.TOGGLE_FILE_MODE',
    run: ({ getState, dispatch }) => {
      const collection = getActiveCollection(getState());
      if (collection) dispatch(toggleCollectionFileMode({ collectionUid: collection.uid }));
    }
  },
  {
    id: 'collection.settings',
    module: 'general',
    label: 'COMMANDS.COLLECTION_SETTINGS',
    run: openCollectionTab('collection-settings', (collection) => collection.uid)
  },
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
    id: 'view.splitRight',
    module: 'general',
    label: 'COMMANDS.SPLIT_RIGHT',
    keyBindings: ['splitPaneRight'],
    run: ({ dispatch }) => dispatch(splitWorkArea({ orientation: 'vertical' }))
  },
  {
    id: 'view.splitDown',
    module: 'general',
    label: 'COMMANDS.SPLIT_DOWN',
    keyBindings: ['splitPaneDown'],
    run: ({ dispatch }) => dispatch(splitWorkArea({ orientation: 'horizontal' }))
  },
  {
    id: 'view.closeSplit',
    module: 'general',
    label: 'COMMANDS.CLOSE_SPLIT',
    isAvailable: (state) => Boolean(selectSplit(state)),
    run: ({ dispatch }) => dispatch(closeSplit())
  },
  {
    id: 'view.focusPaneLeft',
    module: 'general',
    label: 'COMMANDS.FOCUS_PANE_LEFT',
    keyBindings: ['focusPaneLeft'],
    inPalette: false,
    run: focusPaneTowards('vertical', true)
  },
  {
    id: 'view.focusPaneRight',
    module: 'general',
    label: 'COMMANDS.FOCUS_PANE_RIGHT',
    keyBindings: ['focusPaneRight'],
    inPalette: false,
    run: focusPaneTowards('vertical', false)
  },
  {
    id: 'view.focusPaneUp',
    module: 'general',
    label: 'COMMANDS.FOCUS_PANE_UP',
    keyBindings: ['focusPaneUp'],
    inPalette: false,
    run: focusPaneTowards('horizontal', true)
  },
  {
    id: 'view.focusPaneDown',
    module: 'general',
    label: 'COMMANDS.FOCUS_PANE_DOWN',
    keyBindings: ['focusPaneDown'],
    inPalette: false,
    run: focusPaneTowards('horizontal', false)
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

export const isCommandAvailable = (command, state) => !command.isAvailable || command.isAvailable(state);

export const runCommand = (command, context) => (isCommandAvailable(command, context.getState()) ? command.run(context) : false);
