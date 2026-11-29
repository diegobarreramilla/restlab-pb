import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// What strict network mode has stopped since the app started, read from the main process, which does the
// blocking. Zero is the normal answer: the app does not connect anywhere by itself.
const StrictNetworkStatus = ({ enabled }) => {
  const { t } = useTranslation();
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    window?.ipcRenderer
      ?.invoke('renderer:get-strict-network-status')
      .then((result) => !cancelled && setStatus(result))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  if (!enabled || !status) {
    return null;
  }

  const { blockedCount, blockedHosts } = status;

  return (
    <div className="privacy-path-hint strict-network-status" data-testid="strict-network-status">
      {blockedCount === 0
        ? t('STRICT_NETWORK.NOTHING_BLOCKED')
        : t('STRICT_NETWORK.BLOCKED', { count: blockedCount, hosts: blockedHosts.map(({ host }) => host).join(', ') })}
    </div>
  );
};

export default StrictNetworkStatus;
