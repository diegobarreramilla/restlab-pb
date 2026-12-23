import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import classnames from 'classnames';
import { IconCopy, IconDots, IconPencil, IconServer2, IconTrash } from '@tabler/icons';
import toast from 'react-hot-toast';
import { deleteMockResponse, saveMockResponse } from 'providers/ReduxStore/slices/mock-server/index';
import { addTab, closeTabs, updateTabMeta } from 'providers/ReduxStore/slices/tabs';
import { removeMockResponseEditor, syncMockResponseEditorSaved } from 'providers/ReduxStore/slices/collections';
import { cloneMockResponseRecord } from 'utils/mock-server/mock-responses';
import RenameMockResponseModal from 'components/MockServer/MockResponse/RenameMockResponseModal';
import MockConfirmModal from 'components/MockServer/MockConfirmModal';
import MenuDropdown from 'ui/MenuDropdown';
import ActionIcon from 'ui/ActionIcon';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const MockResponseSidebarItem = ({
  response,
  instance,
  collectionUid,
  location
}) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const activeTabUid = useSelector((state) => state.tabs?.activeTabUid);
  const existingResponses = useSelector((state) => state.mockServer.mockResponses[instance.uid] || []);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCloning, setIsCloning] = useState(false);

  const openResponseTab = (nextResponse) => {
    dispatch(addTab({
      uid: nextResponse.uid,
      type: 'mock-response',
      mockServerUid: instance.uid,
      collectionUid,
      responseName: nextResponse.name,
      tabName: nextResponse.name,
      preview: false
    }));
  };

  const handleRenameConfirm = async (name) => {
    setIsRenaming(true);
    try {
      const nextResponse = {
        ...response,
        name
      };

      await dispatch(saveMockResponse({
        ...location,
        response: nextResponse
      })).unwrap();

      dispatch(updateTabMeta({
        uid: response.uid,
        tabName: name,
        responseName: name
      }));
      dispatch(syncMockResponseEditorSaved({
        responseUid: response.uid,
        mockResponse: nextResponse
      }));

      setShowRenameModal(false);
      toast.success(t('MOCK_SERVER.MOCK_RESPONSE_RENAMED'));
    } catch (err) {
      toast.error(err.message || t('MOCK_SERVER.FAILED_TO_RENAME_MOCK_RESPONSE'));
    } finally {
      setIsRenaming(false);
    }
  };

  const handleClone = async () => {
    if (isCloning) {
      return;
    }

    setIsCloning(true);
    try {
      const clonedResponse = cloneMockResponseRecord(response);
      const result = await dispatch(saveMockResponse({
        ...location,
        response: clonedResponse
      })).unwrap();

      openResponseTab(result.response || clonedResponse);
      toast.success(t('MOCK_SERVER.MOCK_RESPONSE_CLONED'));
    } catch (err) {
      toast.error(err.message || t('MOCK_SERVER.FAILED_TO_CLONE_MOCK_RESPONSE'));
    } finally {
      setIsCloning(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setIsDeleting(true);
    try {
      await dispatch(deleteMockResponse({
        ...location,
        responseUid: response.uid
      })).unwrap();

      dispatch(closeTabs({ tabUids: [response.uid] }));
      dispatch(removeMockResponseEditor({ responseUid: response.uid }));
      setShowDeleteModal(false);
      toast.success(t('MOCK_SERVER.MOCK_RESPONSE_DELETED'));
    } catch (err) {
      toast.error(err.message || t('MOCK_SERVER.FAILED_TO_DELETE_MOCK_RESPONSE'));
    } finally {
      setIsDeleting(false);
    }
  };

  const menuItems = [
    {
      id: 'rename',
      leftSection: IconPencil,
      label: t('COMMON.RENAME'),
      testId: `mock-response-sidebar-rename-${response.uid}`,
      onClick: () => setShowRenameModal(true)
    },
    {
      id: 'clone',
      leftSection: IconCopy,
      label: isCloning ? 'Cloning...' : t('MOCK_SERVER.CLONE'),
      disabled: isCloning,
      testId: `mock-response-sidebar-clone-${response.uid}`,
      onClick: handleClone
    },
    {
      id: 'delete',
      leftSection: IconTrash,
      label: t('COMMON.DELETE'),
      className: 'delete-item',
      testId: `mock-response-sidebar-delete-${response.uid}`,
      onClick: () => setShowDeleteModal(true)
    }
  ];

  return (
    <>
      {showRenameModal ? (
        <RenameMockResponseModal
          response={response}
          existingResponses={existingResponses}
          isSaving={isRenaming}
          onClose={() => {
            if (!isRenaming) {
              setShowRenameModal(false);
            }
          }}
          onConfirm={handleRenameConfirm}
        />
      ) : null}

      {showDeleteModal ? (
        <MockConfirmModal
          title={t('MOCK_SERVER.DELETE_MOCK_RESPONSE')}
          confirmText={isDeleting ? 'Deleting...' : t('COMMON.DELETE')}
          confirmDisabled={isDeleting}
          confirmButtonColor="danger"
          dataTestId="delete-mock-response-modal"
          onClose={() => {
            if (!isDeleting) {
              setShowDeleteModal(false);
            }
          }}
          onConfirm={handleDeleteConfirm}
        >
          <Trans i18nKey="MOCK_SERVER.ARE_YOU_SURE_YOU_WANT_TO_2" values={{ name: response?.name }} components={{ c0: <span className="font-medium" /> }} />
        </MockConfirmModal>
      ) : null}

      <div
        className="mock-response-item flex items-center w-full pr-2"
        data-testid={`mock-response-sidebar-item-${response.uid}`}
      >
        <button
          type="button"
          className={classnames(
            'flex-1 min-w-0 text-left h-full pl-8 pr-1 flex items-center gap-2',
            { 'font-medium': activeTabUid === response.uid }
          )}
          onClick={() => openResponseTab(response)}
        >
          <IconServer2 size={14} stroke={1.5} className="flex-shrink-0 opacity-80" aria-hidden="true" />
          <span className="truncate">{response.name}</span>
        </button>
        <MenuDropdown items={menuItems} placement="bottom-end">
          <ActionIcon label={t('MOCK_SERVER.MOCK_RESPONSE_ACTIONS')} className="mock-server-actions flex-shrink-0">
            <IconDots size={18} aria-hidden="true" />
          </ActionIcon>
        </MenuDropdown>
      </div>
    </>
  );
};

export default MockResponseSidebarItem;
