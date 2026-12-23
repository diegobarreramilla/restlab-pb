import React, { useState } from 'react';
import Portal from 'components/Portal/index';
import Modal from 'components/Modal/index';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import { IconFolder } from '@tabler/icons';
import { closeWorkspaceAction } from 'providers/ReduxStore/slices/workspaces/actions';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const DeleteWorkspace = ({ onClose, workspace }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [isDeleting, setIsDeleting] = useState(false);

  const onConfirm = async () => {
    if (isDeleting) return;

    try {
      setIsDeleting(true);
      await dispatch(closeWorkspaceAction(workspace.uid));
      onClose();
    } catch (error) {
      toast.error(error?.message || t('WORKSPACES.AN_ERROR_OCCURRED_WHILE_REMOVING_THE'));
      setIsDeleting(false);
    }
  };

  return (
    <Portal>
      <Modal
        size="sm"
        title={t('WORKSPACES.REMOVE_WORKSPACE')}
        confirmText={isDeleting ? 'Removing...' : t('COMMON.REMOVE')}
        handleConfirm={onConfirm}
        handleCancel={onClose}
        confirmDisabled={isDeleting}
        confirmButtonColor="danger"
        dataTestId="remove-workspace-modal"
      >
        <div className="flex items-center">
          <IconFolder size={18} strokeWidth={1.5} />
          <span className="ml-2 mr-4 font-semibold">{workspace?.name}</span>
        </div>
        {workspace?.pathname && (
          <div className="break-words text-xs mt-1">{workspace.pathname}</div>
        )}
        <div className="mt-4">
          <Trans i18nKey="WORKSPACES.ARE_YOU_SURE_YOU_WANT_TO" values={{ name: workspace?.name }} components={{ c0: <span className="font-semibold" /> }} />
        </div>
        <div className="mt-4">
          {t('WORKSPACES.THE_WORKSPACE_WILL_STILL_BE_AVAILABLE')}
        </div>
      </Modal>
    </Portal>
  );
};

export default DeleteWorkspace;
