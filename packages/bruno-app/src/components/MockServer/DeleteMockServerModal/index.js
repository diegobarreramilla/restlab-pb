import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import MockConfirmModal from 'components/MockServer/MockConfirmModal';
import { deleteMockServerInstance } from 'utils/mock-server/mock-server-instances';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const DeleteMockServerModal = ({ instance, onClose, onDeleted }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  const handleConfirm = async () => {
    try {
      await dispatch(deleteMockServerInstance(instance.uid));
      toast.success(t('MOCK_SERVER.MOCK_SERVER_DELETED'));
      onDeleted?.();
      onClose();
    } catch {
      toast.error(t('MOCK_SERVER.FAILED_TO_DELETE_MOCK_SERVER'));
    }
  };

  return (
    <MockConfirmModal
      title={t('MOCK_SERVER.DELETE_MOCK_SERVER')}
      confirmText={t('COMMON.DELETE')}
      onConfirm={handleConfirm}
      onClose={onClose}
      confirmButtonColor="danger"
      dataTestId="delete-mock-server-modal"
    >
      <Trans i18nKey="MOCK_SERVER.ARE_YOU_SURE_YOU_WANT_TO" values={{ name: instance.name }} components={{ c0: <span className="font-medium" /> }} />
      {instance.sourceType === 'spec' ? (
        <div className="text-xs mt-3 opacity-70">{t('MOCK_SERVER.THIS_REMOVES_THE_MOCK_SERVER_CONFIGURATION')}</div>
      ) : null}
    </MockConfirmModal>
  );
};

export default DeleteMockServerModal;
