import { formatIpcError } from 'utils/common/error';

// The main process reports a failed check with a code; the reason the user reads is chosen here.
export const updateCheckFailureMessage = (t, error) => {
  const code = formatIpcError(error);
  if (code === 'STRICT_NETWORK') return t('UPDATES.STRICT_NETWORK');
  if (code === 'UPDATES_UNREACHABLE') return t('UPDATES.UNREACHABLE');
  if (code.startsWith('UPDATES_UNAVAILABLE')) return t('UPDATES.UNAVAILABLE');
  return t('UPDATES.UNREADABLE');
};
