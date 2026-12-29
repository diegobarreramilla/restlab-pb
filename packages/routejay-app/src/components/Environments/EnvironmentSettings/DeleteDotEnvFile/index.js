import React from 'react';
import Portal from 'components/Portal/index';
import Modal from 'components/Modal/index';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const DeleteDotEnvFile = ({ onClose, onConfirm, filename = '.env' }) => {
  const { t } = useTranslation();
  const handleConfirm = () => {
    onConfirm();
    onClose();
  };

  return (
    <Portal>
      <StyledWrapper>
        <Modal
          size="sm"
          title={t('ENVIRONMENTS.DELETE_FILE', { filename })}
          confirmText={t('COMMON.DELETE')}
          handleConfirm={handleConfirm}
          handleCancel={onClose}
          confirmButtonColor="danger"
        >
          <Trans i18nKey="ENVIRONMENTS.ARE_YOU_SURE_YOU_WANT_TO" values={{ filename }} components={{ c0: <span className="font-medium" /> }} />
        </Modal>
      </StyledWrapper>
    </Portal>
  );
};

export default DeleteDotEnvFile;
