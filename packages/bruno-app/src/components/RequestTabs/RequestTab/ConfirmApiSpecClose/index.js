import React from 'react';
import { IconAlertTriangle } from '@tabler/icons';
import Modal from 'components/Modal';
import Button from 'ui/Button';
import Portal from 'ui/Portal';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const ConfirmApiSpecClose = ({ name, onCancel, onCloseWithoutSave, onSaveAndClose }) => {
  const { t } = useTranslation();
  return (
    <Portal>
      <Modal
        size="md"
        title={t('COMMON.UNSAVED_CHANGES')}
        disableEscapeKey={true}
        disableCloseOnOutsideClick={true}
        closeModalFadeTimeout={150}
        handleCancel={onCancel}
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
        }}
        hideFooter={true}
      >
        <div className="flex items-center font-normal">
          <IconAlertTriangle size={32} strokeWidth={1.5} className="text-yellow-600" />
          <h1 className="ml-2 text-lg font-medium">{t('COMMON.HOLD_ON')}</h1>
        </div>
        <div className="font-normal mt-4">
          <Trans i18nKey="REQUEST_TABS.YOU_HAVE_UNSAVED_CHANGES_IN_THE" values={{ name }} components={{ c0: <span className="font-medium" /> }} />
        </div>

        <div className="flex justify-between mt-6">
          <div>
            <Button color="danger" onClick={onCloseWithoutSave} data-testid="api-spec-discard">
              {t('COMMON.DONT_SAVE')}
            </Button>
          </div>
          <div className="flex gap-2">
            <Button color="secondary" variant="ghost" onClick={onCancel} data-testid="api-spec-cancel">
              {t('COMMON.CANCEL')}
            </Button>
            <Button onClick={onSaveAndClose} data-testid="api-spec-save">
              {t('COMMON.SAVE')}
            </Button>
          </div>
        </div>
      </Modal>
    </Portal>
  );
};

export default ConfirmApiSpecClose;
