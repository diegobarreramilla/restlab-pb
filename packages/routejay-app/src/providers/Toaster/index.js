import React from 'react';
import { Toaster } from 'react-hot-toast';
import { useTheme } from 'providers/Theme';
import { isPlaywright } from 'utils/common';

export const ToastContext = React.createContext();

/**
 * One look for every notice. Notices are for errors and for actions without a visible result (a copy,
 * a file written elsewhere); what the user sees happen on screen, like a new row, needs none. They sit
 * at the bottom right, out of the way of the request being edited, and an error stays long enough to
 * be read.
 */
const TOAST_POSITION = 'bottom-right';
const toastDurations = (playwright) => ({
  default: playwright ? 500 : 2500,
  success: playwright ? 500 : 2500,
  error: playwright ? 500 : 5000
});

export const ToastProvider = (props) => {
  const { theme, displayedTheme } = useTheme();
  const durations = toastDurations(isPlaywright());

  const toastOptions = {
    duration: durations.default,
    style: {
      // Break long word like file-path, URL etc. to prevent overflow
      overflowWrap: 'anywhere',
      borderRadius: theme.border.radius.lg,
      background: displayedTheme === 'light'
        ? theme.background.base
        : theme.background.crust,
      color: theme.text
    },
    success: {
      duration: durations.success,
      iconTheme: { primary: theme.colors.text.green, secondary: theme.background.base }
    },
    error: {
      duration: durations.error,
      iconTheme: { primary: theme.colors.text.danger, secondary: theme.background.base }
    }
  };

  return (
    <ToastContext.Provider {...props} value="toastProvider">
      <Toaster position={TOAST_POSITION} toastOptions={toastOptions} />
      <div>{props.children}</div>
    </ToastContext.Provider>
  );
};

export default ToastProvider;
