import React from 'react';
import { IconAlertTriangle } from '@tabler/icons';
import Modal from 'components/Modal';
import Button from 'ui/Button';
import Portal from 'ui/Portal';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

/**
 * @param {'REQUEST' | 'EXAMPLE' | 'MOCK_RESPONSE'} kind - what has the unsaved changes, the context of the sentence
 * @param {number} count - how many of them `name` lists
 */
const ConfirmRequestClose = ({ name, kind, count = 1, onCancel, onCloseWithoutSave, onSaveAndClose }) => {
  const { t } = useTranslation();
  return (
    <Portal>
      <Modal
        size="md"
        title={t('COMMON.UNSAVED_CHANGES')}
        confirmText={t('COMMON.SAVE_AND_CLOSE')}
        cancelText={t('COMMON.CLOSE_WITHOUT_SAVING')}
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
        <div className="font-normal mt-4 overflow-auto">
          <Trans i18nKey="COMMON.UNSAVED_CHANGES_IN_ITEM" context={kind} count={count} values={{ name }} components={{ name: <span className="font-medium" /> }} />
        </div>

        <div className="flex justify-between mt-6">
          <div>
            <Button color="danger" onClick={onCloseWithoutSave}>
              {t('COMMON.DONT_SAVE')}
            </Button>
          </div>
          <div className="flex gap-2">
            <Button color="secondary" variant="ghost" onClick={onCancel}>
              {t('COMMON.CANCEL')}
            </Button>
            <Button onClick={onSaveAndClose}>{t('COMMON.SAVE')}</Button>
          </div>
        </div>
      </Modal>
    </Portal>
  );
};

export default ConfirmRequestClose;
