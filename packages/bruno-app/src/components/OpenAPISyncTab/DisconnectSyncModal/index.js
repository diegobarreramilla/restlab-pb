import Button from 'ui/Button';
import Modal from 'components/Modal';
import { useTranslation } from 'react-i18next';

const DisconnectSyncModal = ({ onConfirm, onClose }) => {
  const { t } = useTranslation();
  return (
    <Modal
      size="sm"
      title={t('OPENAPI_SYNC.DISCONNECT_SYNC_2')}
      hideFooter={true}
      handleCancel={onClose}
    >
      <div className="disconnect-modal">
        <p className="disconnect-message">
          <>{t('OPENAPI_SYNC.ARE_YOU_SURE_YOU_WANT_TO')} </> <br /> <br />
          <>{t('OPENAPI_SYNC.THIS_WILL_ONLY_DISCONNECT_THE_SYNC')}</>
        </p>
        <div className="disconnect-actions">
          <Button variant="ghost" color="secondary" onClick={onClose}>
            {t('COMMON.CANCEL')}
          </Button>
          <Button color="danger" onClick={onConfirm}>
            {t('OPENAPI_SYNC.DISCONNECT')}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default DisconnectSyncModal;
