import i18n from 'src/i18n';
import { isLinuxOS, isMacOS } from 'utils/common/platform';
import { APP_NAME } from 'utils/branding';

export const KEY_BINDING_SECTIONS = [
  {
    headingKey: 'APP.TABS',
    bindings: {
      closeTab: { mac: 'command+bind+w', windows: 'ctrl+bind+w', name: 'Close Tab', nameKey: 'KEYBINDINGS.CLOSE_TAB' }, // D
      closeAllTabs: { mac: 'command+bind+shift+bind+w', windows: 'ctrl+bind+shift+bind+w', name: 'Close All Tabs', nameKey: 'KEYBINDINGS.CLOSE_ALL_TABS' }, // D
      save: { mac: 'command+bind+s', windows: 'ctrl+bind+s', name: 'Save', nameKey: 'KEYBINDINGS.SAVE' }, // D
      saveAllTabs: { mac: 'command+bind+shift+bind+s', windows: 'ctrl+bind+shift+bind+s', name: 'Save All Tabs', nameKey: 'KEYBINDINGS.SAVE_ALL_TABS' }, // D
      reopenLastClosedTab: { mac: 'command+bind+shift+bind+t', windows: 'ctrl+bind+shift+bind+t', name: 'Reopen Last Closed Tab', nameKey: 'KEYBINDINGS.REOPEN_LAST_CLOSED_TAB' }, // D
      switchToTabAtPosition: { mac: 'command+bind+1+bind+command+bind+8', windows: 'ctrl+bind+1+bind+ctrl+bind+8', name: 'Switch to Tab at Position', nameKey: 'KEYBINDINGS.SWITCH_TO_TAB_AT_POSITION', readOnly: true, displayValue: { mac: 'command+bind+1 - command+bind+8', windows: 'ctrl+bind+1 - ctrl+bind+8' } }, // D
      switchToLastTab: { mac: 'command+bind+9', windows: 'ctrl+bind+9', name: 'Switch to Last Tab', nameKey: 'KEYBINDINGS.SWITCH_TO_LAST_TAB' }, // D
      switchToPreviousTab: { mac: 'shift+bind+command+bind+[', windows: 'shift+bind+ctrl+bind+[', name: 'Switch to Previous Tab', nameKey: 'KEYBINDINGS.SWITCH_TO_PREVIOUS_TAB' }, // D
      switchToNextTab: { mac: 'shift+bind+command+bind+]', windows: 'shift+bind+ctrl+bind+]', name: 'Switch to Next Tab', nameKey: 'KEYBINDINGS.SWITCH_TO_NEXT_TAB' },
      moveTabLeft: { mac: 'command+bind+[', windows: 'ctrl+bind+[', name: 'Move Tab Left', nameKey: 'KEYBINDINGS.MOVE_TAB_LEFT' }, // D
      moveTabRight: { mac: 'command+bind+]', windows: 'ctrl+bind+]', name: 'Move Tab Right', nameKey: 'KEYBINDINGS.MOVE_TAB_RIGHT' }, // D
      switchToTab1: { mac: 'command+bind+1', windows: 'ctrl+bind+1', name: 'Switch to Tab at Position', readOnly: true, hidden: true },
      switchToTab2: { mac: 'command+bind+2', windows: 'ctrl+bind+2', name: 'Switch to Tab at Position', readOnly: true, hidden: true },
      switchToTab3: { mac: 'command+bind+3', windows: 'ctrl+bind+3', name: 'Switch to Tab at Position', readOnly: true, hidden: true },
      switchToTab4: { mac: 'command+bind+4', windows: 'ctrl+bind+4', name: 'Switch to Tab at Position', readOnly: true, hidden: true },
      switchToTab5: { mac: 'command+bind+5', windows: 'ctrl+bind+5', name: 'Switch to Tab at Position', readOnly: true, hidden: true },
      switchToTab6: { mac: 'command+bind+6', windows: 'ctrl+bind+6', name: 'Switch to Tab at Position', readOnly: true, hidden: true },
      switchToTab7: { mac: 'command+bind+7', windows: 'ctrl+bind+7', name: 'Switch to Tab at Position', readOnly: true, hidden: true },
      switchToTab8: { mac: 'command+bind+8', windows: 'ctrl+bind+8', name: 'Switch to Tab at Position', readOnly: true, hidden: true }
    }
  },
  {
    headingKey: 'APP.SIDEBAR',
    bindings: {
      sidebarSearch: { mac: 'command+bind+f', windows: 'ctrl+bind+f', name: 'Search Sidebar', nameKey: 'KEYBINDINGS.SIDEBAR_SEARCH' }, // D
      copyItem: { mac: 'command+bind+c', windows: 'ctrl+bind+c', name: 'Copy Item', nameKey: 'KEYBINDINGS.COPY_ITEM' }, // D
      pasteItem: { mac: 'command+bind+v', windows: 'ctrl+bind+v', name: 'Paste Item', nameKey: 'KEYBINDINGS.PASTE_ITEM' }, // D
      cloneItem: { mac: 'command+bind+d', windows: 'ctrl+bind+d', name: 'Clone Item', nameKey: 'KEYBINDINGS.CLONE_ITEM' }, // D
      renameItem: { mac: 'command+bind+r', windows: 'ctrl+bind+r', name: 'Rename Item', nameKey: 'KEYBINDINGS.RENAME_ITEM' }, // D
      collapseSidebar: { mac: 'command+bind+\\', windows: 'ctrl+bind+\\', name: 'Collapse Sidebar', nameKey: 'KEYBINDINGS.COLLAPSE_SIDEBAR' } // D
    }
  },
  {
    headingKey: 'COMMON.REQUESTS',
    bindings: {
      sendRequest: { mac: 'command+bind+enter', windows: 'ctrl+bind+enter', name: 'Send Request', nameKey: 'KEYBINDINGS.SEND_REQUEST' }, // D
      changeLayout: { mac: 'command+bind+j', windows: 'ctrl+bind+j', name: 'Change Orientation', nameKey: 'KEYBINDINGS.CHANGE_LAYOUT' }, // D
      prettify: { mac: 'alt+bind+shift+bind+f', windows: 'alt+bind+shift+bind+f', name: 'Prettify', nameKey: 'KEYBINDINGS.PRETTIFY' } // D
    }
  },
  {
    headingKey: 'APP.EDITOR',
    bindings: {
      triggerAutocomplete: { mac: 'alt+bind+space', windows: 'ctrl+bind+space', name: 'Trigger Autocomplete', nameKey: 'KEYBINDINGS.TRIGGER_AUTOCOMPLETE' }
    }
  },
  {
    headingKey: 'APP.COLLECTIONS_ENVIRONMENT',
    bindings: {
      importCollection: { mac: 'command+bind+o', windows: 'ctrl+bind+o', name: 'Import Collection', nameKey: 'KEYBINDINGS.IMPORT_COLLECTION' }, // D
      editEnvironment: { mac: 'command+bind+e', windows: 'ctrl+bind+e', name: 'Edit Environment', nameKey: 'KEYBINDINGS.EDIT_ENVIRONMENT' }, // D
      newRequest: { mac: 'command+bind+n', windows: 'ctrl+bind+n', name: 'New Request', nameKey: 'KEYBINDINGS.NEW_REQUEST' } // D
    }
  },
  {
    headingKey: 'APP.MODULES',
    bindings: {
      showModule1: { mac: 'alt+bind+1', windows: 'alt+bind+1', name: 'Show Requests', nameKey: 'KEYBINDINGS.SHOW_MODULE_1' },
      showModule2: { mac: 'alt+bind+2', windows: 'alt+bind+2', name: 'Show Environments', nameKey: 'KEYBINDINGS.SHOW_MODULE_2' },
      showModule3: { mac: 'alt+bind+3', windows: 'alt+bind+3', name: 'Show Specification', nameKey: 'KEYBINDINGS.SHOW_MODULE_3' },
      showModule4: { mac: 'alt+bind+4', windows: 'alt+bind+4', name: 'Show Mock Servers', nameKey: 'KEYBINDINGS.SHOW_MODULE_4' },
      showModule5: { mac: 'alt+bind+5', windows: 'alt+bind+5', name: 'Show Runner', nameKey: 'KEYBINDINGS.SHOW_MODULE_5' },
      showModule6: { mac: 'alt+bind+6', windows: 'alt+bind+6', name: 'Show Git', nameKey: 'KEYBINDINGS.SHOW_MODULE_6' },
      showModule7: { mac: 'alt+bind+7', windows: 'alt+bind+7', name: 'Show Apps', nameKey: 'KEYBINDINGS.SHOW_MODULE_7' },
      showModule8: { mac: 'alt+bind+8', windows: 'alt+bind+8', name: 'Show Journey', nameKey: 'KEYBINDINGS.SHOW_MODULE_8' }
    }
  },
  {
    headingKey: 'COMMON.SEARCH',
    bindings: {
      globalSearch: { mac: 'command+bind+k', windows: 'ctrl+bind+k', name: 'Global Search', nameKey: 'KEYBINDINGS.GLOBAL_SEARCH' } // D
    }
  },
  {
    headingKey: 'COMMON.VIEW',
    bindings: {
      zoomIn: { mac: 'command+bind+=', windows: 'ctrl+bind+=', name: 'Zoom In', nameKey: 'KEYBINDINGS.ZOOM_IN' },
      zoomOut: { mac: 'command+bind+-', windows: 'ctrl+bind+-', name: 'Zoom Out', nameKey: 'KEYBINDINGS.ZOOM_OUT' },
      resetZoom: { mac: 'command+bind+0', windows: 'ctrl+bind+0', name: 'Reset Zoom', nameKey: 'KEYBINDINGS.RESET_ZOOM' },
      splitPaneRight: { mac: 'alt+bind+\\', windows: 'alt+bind+\\', name: 'Split Right', nameKey: 'KEYBINDINGS.SPLIT_PANE_RIGHT' },
      splitPaneDown: { mac: 'alt+bind+shift+bind+\\', windows: 'alt+bind+shift+bind+\\', name: 'Split Down', nameKey: 'KEYBINDINGS.SPLIT_PANE_DOWN' },
      focusPaneLeft: { mac: 'alt+bind+h', windows: 'alt+bind+h', name: 'Focus Left Pane', nameKey: 'KEYBINDINGS.FOCUS_PANE_LEFT' },
      focusPaneDown: { mac: 'alt+bind+j', windows: 'alt+bind+j', name: 'Focus Pane Below', nameKey: 'KEYBINDINGS.FOCUS_PANE_DOWN' },
      focusPaneUp: { mac: 'alt+bind+k', windows: 'alt+bind+k', name: 'Focus Pane Above', nameKey: 'KEYBINDINGS.FOCUS_PANE_UP' },
      focusPaneRight: { mac: 'alt+bind+l', windows: 'alt+bind+l', name: 'Focus Right Pane', nameKey: 'KEYBINDINGS.FOCUS_PANE_RIGHT' }
    }
  },
  {
    headingKey: 'APP.DEVELOPER_TOOL',
    bindings: {
      openTerminal: { mac: 'command+bind+t', windows: 'ctrl+bind+t', name: 'Open in Terminal', nameKey: 'KEYBINDINGS.OPEN_TERMINAL' } // D
    }
  },
  {
    headingKey: 'APP.OTHERS',
    bindings: {
      openPreferences: { mac: 'command+bind+,', windows: 'ctrl+bind+,', name: 'Open Preferences', nameKey: 'KEYBINDINGS.OPEN_PREFERENCES' }, // D
      closeRoutejay: { mac: 'command+bind+q', windows: 'ctrl+bind+shift+bind+q', name: `Close ${APP_NAME}` } // D
    }
  }
];

export const KEY_BINDING_SEPARATOR = '+bind+';

// Linux has no bindings of its own and shares the 'windows' set.
export const getKeyBindingOS = () => (isMacOS() ? 'mac' : 'windows');

// Linux is separate for display only: its Meta key is labelled Super, not Win.
export const getKeyBindingDisplayOS = () => (isLinuxOS() ? 'linux' : getKeyBindingOS());

const BINDING_OS_BY_DISPLAY_OS = { mac: 'mac', windows: 'windows', linux: 'windows' };

export const MODIFIER_SYMBOLS = {
  mac: {
    command: '⌘',
    ctrl: '⌃',
    alt: '⌥',
    shift: '⇧'
  },
  windows: {
    ctrl: 'Ctrl',
    alt: 'Alt',
    shift: 'Shift',
    command: 'Win'
  },
  linux: {
    ctrl: 'Ctrl',
    alt: 'Alt',
    shift: 'Shift',
    command: 'Super'
  }
};

// Display only; stored bindings keep their own order. macOS follows Apple's HIG;
// Windows/Linux match Electron's native menus (drawn by Chromium).
const DISPLAY_MODIFIER_ORDER = {
  mac: ['ctrl', 'alt', 'shift', 'command'],
  windows: ['command', 'alt', 'ctrl', 'shift']
};

export const fromKeysString = (keysStr) => (keysStr ? keysStr.split(KEY_BINDING_SEPARATOR).filter(Boolean) : []);

export const orderKeysForDisplay = (keysArr, os) => {
  const modifierOrder = DISPLAY_MODIFIER_ORDER[os] || DISPLAY_MODIFIER_ORDER.windows;
  const rank = (key) => {
    const index = modifierOrder.indexOf(key);
    return index === -1 ? modifierOrder.length : index;
  };
  return [...keysArr].sort((a, b) => rank(a) - rank(b));
};

export const formatSingleKeyForDisplay = (key, os) => {
  if (MODIFIER_SYMBOLS[os]?.[key]) return MODIFIER_SYMBOLS[os][key];
  if (key.length === 1) return key.toUpperCase();

  const SPECIAL_LABELS = {
    enter: os === 'mac' ? '↩' : i18n.t('APP.KEY_ENTER'),
    backspace: os === 'mac' ? '⌫' : i18n.t('APP.KEY_BACKSPACE'),
    tab: os === 'mac' ? '⇥' : 'Tab',
    delete: os === 'mac' ? '⌦' : i18n.t('APP.KEY_DELETE'),
    esc: os === 'mac' ? '⎋' : 'Esc',
    space: os === 'mac' ? '␣' : i18n.t('APP.KEY_SPACE'),
    arrowup: '↑',
    arrowdown: '↓',
    arrowleft: '←',
    arrowright: '→',
    pageup: i18n.t('APP.KEY_PAGE_UP'),
    pagedown: i18n.t('APP.KEY_PAGE_DOWN'),
    home: i18n.t('APP.KEY_HOME'),
    end: i18n.t('APP.KEY_END')
  };

  return SPECIAL_LABELS[key] || key.charAt(0).toUpperCase() + key.slice(1);
};

export const formatKeysForDisplay = (keysArr, os, separator = ' + ') => {
  if (!keysArr?.length) return '';
  return orderKeysForDisplay(keysArr, os).map((key) => formatSingleKeyForDisplay(key, os)).join(separator);
};

export const getKeyBindingForActionByOS = (action, userKeyBindings, os) => {
  const merged = getMergedKeyBindings(userKeyBindings);
  return merged?.[action]?.[os] || '';
};

export const getKeyBindingDisplayTextByOS = (action, userKeyBindings, displayOS, separator) => {
  const keysStr = getKeyBindingForActionByOS(action, userKeyBindings, BINDING_OS_BY_DISPLAY_OS[displayOS]);
  return formatKeysForDisplay(fromKeysString(keysStr), displayOS, separator);
};

/**
 * Converts keybindings from storage format (+bind+) to Mousetrap format (+)
 * Storage format uses +bind+ as separator to avoid conflicts with the actual + key
 * Mousetrap uses + as the separator
 * Also converts arrow key names to Mousetrap format
 *
 * @param {string} keysStr - Keybinding string in storage format
 * @returns {string|null} Keybinding string in Mousetrap format, or null if empty
 */
export const toMousetrapCombo = (keysStr) => {
  if (!keysStr) return null;

  // Split by +bind+ separator
  const parts = fromKeysString(keysStr);

  // Convert arrow key names from browser format to Mousetrap format
  const converted = parts.map((part) => {
    const lower = part.toLowerCase();
    if (lower === 'arrowup') return 'up';
    if (lower === 'arrowdown') return 'down';
    if (lower === 'arrowleft') return 'left';
    if (lower === 'arrowright') return 'right';
    return lower;
  });

  return converted.join('+');
};

/**
 * Merges default key bindings with user preferences.
 * Uses KEY_BINDING_SECTIONS as the source of truth for defaults.
 *
 * @param {Object} userKeyBindings - User's custom key bindings from preferences (preferences.keyBindings)
 * @returns {Object} Merged key bindings object
 */
export const getMergedKeyBindings = (userKeyBindings) => {
  const merged = {};

  // Start with defaults from KEY_BINDING_SECTIONS (source of truth)
  for (const section of KEY_BINDING_SECTIONS) {
    for (const [action, binding] of Object.entries(section.bindings || {})) {
      merged[action] = { ...binding };
    }
  }

  // Override with user preferences
  if (userKeyBindings && typeof userKeyBindings === 'object') {
    for (const [action, binding] of Object.entries(userKeyBindings)) {
      if (merged[action]) {
        merged[action] = {
          ...merged[action],
          ...binding
        };
      }
    }
  }

  return merged;
};

/**
 * Retrieves the Mousetrap-compatible key combos for a specific action across all operating systems.
 * Reads from merged defaults + user preferences.
 *
 * @param {string} action - The action for which to retrieve key bindings.
 * @param {Object} [userKeyBindings] - User's custom key bindings from preferences
 * @returns {string[]|null} Array of Mousetrap-compatible combo strings, or null if the action is not found.
 */
export const getKeyBindingsForActionAllOS = (action, userKeyBindings) => {
  const merged = getMergedKeyBindings(userKeyBindings);
  const actionBindings = merged[action];

  if (!actionBindings) {
    console.warn(`Action "${action}" not found in KeyMapping.`);
    return null;
  }

  const combo = toMousetrapCombo(actionBindings[getKeyBindingOS()]);
  return combo ? [combo] : null;
};
