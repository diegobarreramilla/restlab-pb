import React from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import Modal from 'components/Modal';
import { disconnectCollectionFromGit } from 'providers/ReduxStore/slices/workspaces/actions';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const RemoveGitRemote = ({ collectionPath, collectionName, remoteUrl, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const activeWorkspaceUid = useSelector((state) => state.workspaces.activeWorkspaceUid);

  const handleConfirm = () => {
    dispatch(
      disconnectCollectionFromGit({
        workspaceUid: activeWorkspaceUid,
        collectionPath
      })
    )
      .then(() => {
        toast.success(t('WORKSPACE_HOME.GIT_REMOTE_REMOVED'));
        onClose();
      })
      .catch(() => {
        // toast already handled in the thunk
      });
  };

  return (
    <Modal
      size="md"
      title={t('WORKSPACE_HOME.REMOVE_GIT_REMOTE')}
      confirmText={t('COMMON.REMOVE')}
      confirmButtonColor="primary"
      handleConfirm={handleConfirm}
      handleCancel={onClose}
    >
      <div className="text-sm leading-relaxed break-words">
        <p className="m-0">
          <Trans i18nKey="WORKSPACE_HOME.DISCONNECT_FROM_ITS_GIT_REMOTE" values={{ collectionName }} components={{ c0: <span className="font-medium break-words" title={collectionName} /> }} />
        </p>
        {remoteUrl ? (
          <p className="mt-2 mb-0 font-mono text-xs text-muted break-all">{remoteUrl}</p>
        ) : null}
        <p className="mt-3 mb-0 text-xs text-muted">
          <Trans i18nKey="WORKSPACE_HOME.THIS_ONLY_REMOVES_THE_REMOTE_URL" components={{ c0: <span className="font-mono" />, c1: <span className="font-mono" /> }} />
        </p>
      </div>
    </Modal>
  );
};

export default RemoveGitRemote;
