import { IconFileText } from '@tabler/icons';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { callIpc } from 'utils/common/ipc';

const Licenses = () => {
  const { t } = useTranslation();

  const open = () => {
    callIpc('renderer:open-third-party-licenses').catch(() => toast.error(t('SUPPORT.LICENSES_FAILED')));
  };

  return (
    <div className="support-card">
      <button type="button" className="support-link" onClick={open} data-testid="support-licenses">
        <span className="support-link-tile">
          <IconFileText size={16} strokeWidth={1.5} aria-hidden="true" />
        </span>
        <span className="support-link-text">
          <span className="support-link-label">{t('SUPPORT.LICENSES')}</span>
          <span className="support-link-description">{t('SUPPORT.LICENSES_DESCRIPTION')}</span>
        </span>
      </button>
    </div>
  );
};

export default Licenses;
