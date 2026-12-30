import React from 'react';
import useOnlineStatus from 'hooks/useOnlineStatus';
import useConnectionPhase from 'hooks/useConnectionPhase';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const OfflineBadge = () => {
  const { t } = useTranslation();
  const isOnline = useOnlineStatus();
  const phase = useConnectionPhase(isOnline);

  if (phase === 'hidden') {
    return null;
  }

  const isOffline = phase === 'offline';

  return (
    <StyledWrapper
      role="status"
      data-testid="offline-badge"
      data-state={phase}
      title={isOffline ? t('OFFLINE.OFFLINE_TITLE') : t('OFFLINE.RESTORED_TITLE')}
    >
      <span className="label-stack">
        <span className="offline-label" data-active={isOffline} aria-hidden={!isOffline}>{t('OFFLINE.OFFLINE')}</span>
        <span className="restored-label" data-active={!isOffline} aria-hidden={isOffline}>{t('OFFLINE.BACK_ONLINE')}</span>
      </span>
      <span className="offline-detail" data-active={isOffline} aria-hidden={!isOffline}>{t('OFFLINE.WORKING_LOCALLY')}</span>
    </StyledWrapper>
  );
};

export default OfflineBadge;
