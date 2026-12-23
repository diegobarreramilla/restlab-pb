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
        toast.success(t('SIDEBAR.API_SPEC_REMOVED_FROM_WORKSPACE'));
        onClose();
      })
      .catch(() => toast.error(t('SIDEBAR.AN_ERROR_OCCURRED_WHILE_REMOVING_THE')));

  return (
    <ConfirmApiSpecAction
      apiSpec={apiSpec}
      title={t('SIDEBAR.REMOVE_FROM_WORKSPACE')}
      confirmText={t('COMMON.REMOVE')}
      question="Are you sure you want to remove the following API Spec from this workspace?"
      note="The file stays on disk at the above location and can be opened again later."
      unsavedChangesMessage="You have unsaved changes in this spec. Removing it from the workspace will discard them."
      dataTestId="remove-api-spec-modal"
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
};

export default RemoveApiSpec;
