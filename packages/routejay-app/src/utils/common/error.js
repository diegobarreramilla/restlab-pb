import toast from 'react-hot-toast';
import i18n from 'src/i18n';

// levels: 'warning, error'
export class RoutejayError extends Error {
  constructor(message, level) {
    super(message);
    this.name = 'RoutejayError';
    this.level = level || 'error';
  }
}

export const parseError = (error, defaultErrorMsg) => {
  if (error instanceof RoutejayError) {
    return error.message;
  }

  return error.message ? error.message : defaultErrorMsg ?? i18n.t('ERRORS.AN_ERROR_OCCURRED');
};

export const toastError = (error, defaultErrorMsg) => {
  let errorMsg = parseError(error, defaultErrorMsg);

  if (error instanceof RoutejayError) {
    if (error.level === 'warning') {
      return toast(errorMsg, {
        icon: '⚠️',
        duration: 3000
      });
    }
    return toast.error(errorMsg, {
      duration: 3000
    });
  }

  return toast.error(errorMsg);
};

export function formatIpcError(error) {
  if (!(error instanceof Error)) return error;
  if (!error?.message) return ''; // Avoid returning `null` or `undefined`
  // https://github.com/electron/electron/blob/659e79fc08c6ffc2f7506dd1358918d97d240147/lib/renderer/api/ipc-renderer.ts#L24-L30
  // There is no other way to get rid of this error prefix as of now.
  return error.message.replace(/^Error invoking remote method '.+?': (\w*Error: )?/, '');
}

/**
 * The main process names some errors after their kind (`translatedError` in routejay-electron/src/i18n) because
 * their message is translated; over IPC the kind survives only as "<kind>Error: " in front of the message.
 */
export const isIpcErrorOfKind = (error, kind) => typeof error?.message === 'string' && error.message.includes(`${kind}Error: `);
