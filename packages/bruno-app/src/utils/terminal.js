import { openConsole, setActiveTab, requestTerminalAtCwd } from 'providers/ReduxStore/slices/logs';
import { getSessionId } from 'components/Devtools/Console/TerminalTab';

/**
 * Opens the devtools console and switches to the terminal tab
 * Optionally opens/switches to a terminal session at a specific CWD
 * @param {Function} dispatch - Redux dispatch function
 * @param {string} [cwd] - Optional CWD path. If provided, checks for existing session at that CWD or creates new one
 */
export const openDevtoolsAndSwitchToTerminal = async (dispatch, cwd = null) => {
  // Open console if closed
  dispatch(openConsole());

  // Switch to terminal tab
  dispatch(setActiveTab('terminal'));

  // The request waits in the store until TerminalTab mounts, which can be after its code loads.
  if (cwd) {
    dispatch(requestTerminalAtCwd(cwd));
  }
};

/**
 * Gets the current terminal session ID if a terminal session is running
 * @returns {string|null} The session ID if terminal session exists, null otherwise
 */
export const getSessionID = () => {
  return getSessionId();
};
