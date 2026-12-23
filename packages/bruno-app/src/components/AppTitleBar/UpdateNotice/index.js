import { useContext } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { updateActivePreferencesTab } from 'providers/ReduxStore/slices/app';
import { HotkeysContext } from 'providers/Hotkeys';
import StyledWrapper from './StyledWrapper';

// A quiet word in the title bar when an update is ready or must be downloaded; the choices live in Preferences › Updates.
const UpdateNotice = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { runCommand } = useContext(HotkeysContext);
  const status = useSelector((state) => state.app.updateStatus);

  if (!status?.update || !['ready', 'available'].includes(status.state)) return null;

  const { version, mandatory } = status.update;
  const ready = status.state === 'ready';
  const label = mandatory ? t('UPDATES.NOTICE_SECURITY') : ready ? t('UPDATES.NOTICE_READY') : t('UPDATES.NOTICE_AVAILABLE');
  const title = ready
    ? t(mandatory ? 'UPDATES.NOTICE_READY_MANDATORY_TITLE' : 'UPDATES.NOTICE_READY_TITLE', { version })
    : t(mandatory ? 'UPDATES.NOTICE_DOWNLOAD_MANDATORY_TITLE' : 'UPDATES.NOTICE_DOWNLOAD_TITLE', { version });

  const open = () => {
    dispatch(updateActivePreferencesTab({ tab: 'updates' }));
    runCommand('preferences.open');
  };

  return (
    <StyledWrapper type="button" onClick={open} title={title} data-mandatory={mandatory} data-testid="update-notice">
      {label}
    </StyledWrapper>
  );
};

export default UpdateNotice;
