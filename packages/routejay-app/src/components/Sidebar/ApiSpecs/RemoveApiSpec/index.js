import React from 'react';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import { removeApiSpecFromWorkspace } from 'providers/ReduxStore/slices/apiSpec';
import ConfirmApiSpecAction from 'components/Sidebar/ApiSpecs/ConfirmApiSpecAction';
import { useTranslation } from 'react-i18next';

const RemoveApiSpec = ({ onClose, apiSpec }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  const onConfirm = () =>
    dispatch(removeApiSpecFromWorkspace({ uid: apiSpec.uid }))
      .then(() => {
        onClose();
      })
      .catch(() => toast.error(t('SIDEBAR.AN_ERROR_OCCURRED_WHILE_REMOVING_THE')));

  return (
    <ConfirmApiSpecAction
      apiSpec={apiSpec}
      title={t('SIDEBAR.REMOVE_FROM_WORKSPACE')}
      confirmText={t('COMMON.REMOVE')}
      question={t('MESSAGES.REMOVE_SPEC_CONFIRM')}
      note={t('MESSAGES.REMOVE_SPEC_NOTE')}
      unsavedChangesMessage={t('SIDEBAR.YOU_HAVE_UNSAVED_CHANGES_IN_THIS_3')}
      dataTestId="remove-api-spec-modal"
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
};

export default RemoveApiSpec;
