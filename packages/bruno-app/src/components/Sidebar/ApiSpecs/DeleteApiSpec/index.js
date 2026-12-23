import React from 'react';
import toast from 'react-hot-toast';
import { useDispatch, useSelector } from 'react-redux';
import { deleteApiSpec } from 'providers/ReduxStore/slices/apiSpec';
import { countCollectionsSyncingFromSpec } from 'utils/api-specs';
import { formatIpcError } from 'utils/common/error';
import ConfirmApiSpecAction from 'components/Sidebar/ApiSpecs/ConfirmApiSpecAction';
import { useTranslation } from 'react-i18next';

const DeleteApiSpec = ({ onClose, apiSpec }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const connectedCollectionsCount = useSelector((state) => {
    const activeWorkspace = state.workspaces.workspaces.find((w) => w.uid === state.workspaces.activeWorkspaceUid);
    return countCollectionsSyncingFromSpec(state.collections.collections, activeWorkspace, apiSpec.pathname);
  });

  const onConfirm = () =>
    dispatch(deleteApiSpec({ uid: apiSpec.uid }))
      .then((result) => {
        if (result?.workspaceUpdated === false) {
          toast(t('SIDEBAR.API_SPEC_DELETED_BUT_WORKSPACE_YML'), { icon: '⚠️' });
        } else {
          toast.success(t('SIDEBAR.API_SPEC_DELETED'));
        }
        onClose();
      })
      .catch((err) => toast.error(formatIpcError(err) || t('SIDEBAR.AN_ERROR_OCCURRED_WHILE_DELETING_THE')));

  const warnings = connectedCollectionsCount > 0
    ? [{ testId: 'api-spec-connected-collections-warning', message: t('SIDEBAR.SPEC_DELETE_STOPS_SYNC', { count: connectedCollectionsCount }) }]
    : [];

  return (
    <ConfirmApiSpecAction
      apiSpec={apiSpec}
      title={t('SIDEBAR.DELETE_API_SPEC')}
      confirmText={t('COMMON.DELETE')}
      question="Are you sure you want to delete the following API Spec?"
      note="The file will be permanently deleted from disk at the above location. This cannot be undone."
      unsavedChangesMessage="You have unsaved changes in this spec. Deleting it will discard them."
      warnings={warnings}
      dataTestId="delete-api-spec-modal"
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
};

export default DeleteApiSpec;
