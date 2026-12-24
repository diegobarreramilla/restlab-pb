import { useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';

const useEndpointActions = (collection, collectionDrift, reloadDrift) => {
  const { t } = useTranslation();
  const [pendingAction, setPendingAction] = useState(null);

  // Action execution helper — runs IPC call(s), shows toast, reloads drift
  const executeEndpointAction = async (ipcCalls, successMsg, errorMsg) => {
    try {
      const { ipcRenderer } = window;
      if (Array.isArray(ipcCalls[0])) {
        await Promise.all(ipcCalls.map(([channel, params]) => ipcRenderer.invoke(channel, params)));
      } else {
        const [channel, params] = ipcCalls;
        await ipcRenderer.invoke(channel, params);
      }
      toast.success(successMsg);
      await reloadDrift();
    } catch (err) {
      console.error(`Error: ${errorMsg}`, err);
      toast.error(errorMsg);
    }
  };

  // Confirmation handlers — show modal before executing
  const handleResetEndpoint = (endpoint) => {
    setPendingAction({
      type: 'reset-endpoint',
      title: t('OPENAPI_SYNC.RESET_ENDPOINT'),
      message: t('OPENAPI_SYNC.ARE_YOU_SURE_YOU_WANT_TO_2', { method: endpoint.method, path: endpoint.path }),
      endpoint
    });
  };

  const handleResetAllModified = () => {
    if (!collectionDrift?.modified?.length) return;
    setPendingAction({
      type: 'reset-all-modified',
      title: t('OPENAPI_SYNC.RESET_ALL_MODIFIED'),
      message: t('OPENAPI_SYNC.ARE_YOU_SURE_YOU_WANT_TO_3', { count: collectionDrift.modified.length })
    });
  };

  const handleDeleteEndpoint = (endpoint) => {
    setPendingAction({
      type: 'delete-endpoint',
      title: t('OPENAPI_SYNC.DELETE_ENDPOINT_2'),
      message: t('OPENAPI_SYNC.ARE_YOU_SURE_YOU_WANT_TO_4', { method: endpoint.method, path: endpoint.path }),
      endpoint
    });
  };

  const handleDeleteAllLocalOnly = () => {
    if (!collectionDrift?.localOnly?.length) return;
    setPendingAction({
      type: 'delete-all-local',
      title: t('OPENAPI_SYNC.DELETE_ALL_LOCAL_ENDPOINTS'),
      message: t('OPENAPI_SYNC.ARE_YOU_SURE_YOU_WANT_TO_5', { count: collectionDrift.localOnly.length })
    });
  };

  const handleRevertAllChanges = () => {
    const modifiedCount = collectionDrift?.modified?.length || 0;
    const missingCount = collectionDrift?.missing?.length || 0;
    const localOnlyCount = collectionDrift?.localOnly?.length || 0;

    setPendingAction({
      type: 'revert-all',
      title: t('OPENAPI_SYNC.REVERT_ALL_CHANGES'),
      message: t('OPENAPI_SYNC.ARE_YOU_SURE_YOU_WANT_TO_6', { modifiedCount, missingCount, localOnlyCount })
    });
  };

  const handleAddMissingEndpoint = (endpoint) => {
    setPendingAction({
      type: 'restore-endpoint',
      title: t('OPENAPI_SYNC.RESTORE_ENDPOINT'),
      message: t('OPENAPI_SYNC.ARE_YOU_SURE_YOU_WANT_TO_7', { method: endpoint.method, path: endpoint.path }),
      endpoint
    });
  };

  const handleAddAllMissing = () => {
    if (!collectionDrift?.missing?.length) return;
    setPendingAction({
      type: 'restore-all-missing',
      title: t('OPENAPI_SYNC.RESTORE_ALL_MISSING'),
      message: t('OPENAPI_SYNC.ARE_YOU_SURE_YOU_WANT_TO_8', { count: collectionDrift.missing.length })
    });
  };

  // Execute confirmed action
  const confirmPendingAction = async () => {
    if (!pendingAction) return;

    const { type, endpoint } = pendingAction;
    setPendingAction(null);

    switch (type) {
      case 'reset-endpoint':
        return executeEndpointAction(
          ['renderer:reset-endpoints-to-spec', { collectionPath: collection.pathname, endpoints: [endpoint] }],
          `Reset ${endpoint.method} ${endpoint.path} to spec`,
          t('MESSAGES.RESET_ENDPOINT_FAILED')
        );
      case 'reset-all-modified':
        return executeEndpointAction(
          ['renderer:reset-endpoints-to-spec', { collectionPath: collection.pathname, endpoints: collectionDrift.modified }],
          `Reset ${collectionDrift.modified.length} endpoints to spec`,
          t('MESSAGES.RESET_ENDPOINTS_FAILED')
        );
      case 'delete-endpoint':
        return executeEndpointAction(
          ['renderer:delete-endpoints', { collectionPath: collection.pathname, collectionUid: collection.uid, endpoints: [endpoint] }],
          `Deleted ${endpoint.method} ${endpoint.path}`,
          t('MESSAGES.DELETE_ENDPOINT_FAILED')
        );
      case 'delete-all-local':
        return executeEndpointAction(
          ['renderer:delete-endpoints', { collectionPath: collection.pathname, collectionUid: collection.uid, endpoints: collectionDrift.localOnly }],
          `Deleted ${collectionDrift.localOnly.length} local-only endpoints`,
          t('MESSAGES.DELETE_ENDPOINTS_FAILED')
        );
      case 'revert-all': {
        const calls = [];
        if (collectionDrift?.modified?.length > 0) {
          calls.push(['renderer:reset-endpoints-to-spec', { collectionPath: collection.pathname, endpoints: collectionDrift.modified }]);
        }
        if (collectionDrift?.missing?.length > 0) {
          calls.push(['renderer:add-missing-endpoints', { collectionPath: collection.pathname, endpoints: collectionDrift.missing }]);
        }
        if (collectionDrift?.localOnly?.length > 0) {
          calls.push(['renderer:delete-endpoints', { collectionPath: collection.pathname, collectionUid: collection.uid, endpoints: collectionDrift.localOnly }]);
        }
        return executeEndpointAction(calls, t('MESSAGES.CHANGES_DISCARDED'), t('MESSAGES.DISCARD_CHANGES_FAILED'));
      }
      case 'restore-endpoint':
        return executeEndpointAction(
          ['renderer:add-missing-endpoints', { collectionPath: collection.pathname, endpoints: [endpoint] }],
          `Added ${endpoint.method} ${endpoint.path} to collection`,
          t('MESSAGES.ADD_ENDPOINT_FAILED')
        );
      case 'restore-all-missing':
        return executeEndpointAction(
          ['renderer:add-missing-endpoints', { collectionPath: collection.pathname, endpoints: collectionDrift.missing }],
          `Added ${collectionDrift.missing.length} endpoints to collection`,
          t('MESSAGES.ADD_ENDPOINTS_FAILED')
        );
    }
  };

  return {
    pendingAction, setPendingAction,
    confirmPendingAction,
    handleResetEndpoint,
    handleResetAllModified,
    handleDeleteEndpoint,
    handleDeleteAllLocalOnly,
    handleRevertAllChanges,
    handleAddMissingEndpoint,
    handleAddAllMissing
  };
};

export default useEndpointActions;
