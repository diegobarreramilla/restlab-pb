import React, { useState, useMemo, useRef } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import {
  IconBox,
  IconTrash,
  IconEdit,
  IconShare,
  IconDots,
  IconX,
  IconFolder,
  IconBrandGit,
  IconUnlink,
  IconCopy
} from '@tabler/icons';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { mountCollection, showInFolder } from 'providers/ReduxStore/slices/collections/actions';
import { removeCollectionFromWorkspaceAction } from 'providers/ReduxStore/slices/workspaces/actions';
import { getRevealInFolderLabel } from 'utils/common/platform';
import { normalizePath } from 'utils/common/path';
import toast from 'react-hot-toast';
import RenameCollection from 'components/Sidebar/Collections/Collection/RenameCollection';
import RemoveCollections from 'components/Sidebar/Collections/Collection/RemoveCollections';
import DeleteCollection from 'components/Sidebar/Collections/Collection/DeleteCollection';
import ShareCollection from 'components/ShareCollection';
import Dropdown from 'components/Dropdown';
import StatusBadge from 'ui/StatusBadge';
import ConnectGitRemote from './ConnectGitRemote';
import RemoveGitRemote from './RemoveGitRemote';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import { mapOf } from 'utils/journey';

/** What is in a collection, once it has been read from the disk. */
const CollectionFacts = ({ collection }) => {
  const { t } = useTranslation();
  const { total, loose } = mapOf(collection);
  if (!total) return null;
  const linked = total - loose.length;
  return (
    <div className="collection-facts">
      <span>{t('WORKSPACE_HOME.REQUESTS', { count: total })}</span>
      {linked > 0 && <span>{t('JOURNEY.FACT_LINKED', { count: linked })}</span>}
    </div>
  );
};

const CollectionsList = ({ workspace }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { collections } = useSelector((state) => state.collections);
  const dropdownRefs = useRef({});

  const [renameCollectionModalOpen, setRenameCollectionModalOpen] = useState(false);
  const [removeCollectionModalOpen, setRemoveCollectionModalOpen] = useState(false);
  const [deleteCollectionModalOpen, setDeleteCollectionModalOpen] = useState(false);
  const [shareCollectionModalOpen, setShareCollectionModalOpen] = useState(false);
  const [selectedCollectionUid, setSelectedCollectionUid] = useState(null);
  const [gitTarget, setGitTarget] = useState(null);
  const [showConnectGitModal, setShowConnectGitModal] = useState(false);
  const [showRemoveGitModal, setShowRemoveGitModal] = useState(false);

  const isDefaultWorkspace = workspace?.type === 'default';

  const isNotCloned = (collection) => !isDefaultWorkspace && collection.notFoundLocally;

  const unopenableCollections = useMemo(() => {
    return (workspace.unopenableCollections || []).map((wc) => ({
      uid: `unopenable-${wc.path}`,
      name: wc.name,
      pathname: wc.path,
      items: [],
      environments: [],
      isGitBacked: false,
      isLoaded: false,
      failedToOpen: true,
      git: { gitRootPath: null },
      routejayConfig: {},
      root: {
        request: {
          headers: [],
          auth: { mode: 'none' },
          vars: { req: [], res: [] },
          script: { req: '', res: '' },
          tests: ''
        },
        docs: ''
      }
    }));
  }, [workspace.unopenableCollections]);

  const workspaceCollections = useMemo(() => {
    if (!workspace.collections || workspace.collections.length === 0) {
      return unopenableCollections;
    }

    const filteredCollections = workspace.collections.filter((wc) => {
      if (workspace.scratchTempDirectory) {
        return normalizePath(wc.path) !== normalizePath(workspace.scratchTempDirectory);
      }
      return true;
    });

    const resolvedCollections = filteredCollections.map((wc) => {
      const loadedCollection = collections.find(
        (c) => normalizePath(c.pathname) === normalizePath(wc.path)
      );

      if (loadedCollection) {
        return {
          ...loadedCollection,
          isGitBacked: !!wc.remote,
          gitRemoteUrl: wc.remote
        };
      }

      return {
        uid: `unloaded-${wc.path}`,
        name: wc.name,
        pathname: wc.path,
        items: [],
        environments: [],
        isGitBacked: !!wc.remote,
        isLoaded: false,
        notFoundLocally: !!wc.notFoundLocally,
        gitRemoteUrl: wc.remote,
        git: { gitRootPath: null },
        routejayConfig: {},
        root: {
          request: {
            headers: [],
            auth: { mode: 'none' },
            vars: { req: [], res: [] },
            script: { req: '', res: '' },
            tests: ''
          },
          docs: ''
        }
      };
    });

    const unopenablePaths = new Set(unopenableCollections.map((c) => normalizePath(c.pathname)));

    return [
      ...resolvedCollections.filter((c) => !unopenablePaths.has(normalizePath(c.pathname))),
      ...unopenableCollections
    ];
  }, [workspace.collections, workspace.scratchTempDirectory, collections, unopenableCollections]);

  const handleOpenCollectionClick = (collection, event) => {
    if (event.target.closest('.collection-menu')) {
      return;
    }

    if (collection.failedToOpen) {
      toast.error(t('WORKSPACE_HOME.COLLECTION_COULD_NOT_BE_OPENED', { name: collection.name }));
      return;
    }

    if (collection.isLoaded === false) {
      if (collection.isGitBacked) {
        toast.error(t('WORKSPACE_HOME.COLLECTION_NEEDS_TO_BE_CLONED_FIRST', { name: collection.name }));
      } else {
        toast.error(t('WORKSPACE_HOME.COLLECTION_DOES_NOT_EXIST_ON_DISK', { name: collection.name }));
      }
      return;
    }

    dispatch(
      mountCollection({
        collectionUid: collection.uid,
        collectionPathname: collection.pathname,
        routejayConfig: collection.routejayConfig
      })
    );

    dispatch(
      addTab({
        uid: collection.uid,
        collectionUid: collection.uid,
        type: 'collection-settings'
      })
    );
  };

  const handleRenameCollection = (collection) => {
    dropdownRefs.current[collection.uid]?.hide();
    if (collection.isLoaded === false) {
      toast.error(t('WORKSPACE_HOME.CANNOT_RENAME_COLLECTIONS_THAT_ARE_NOT'));
      return;
    }
    setSelectedCollectionUid(collection.uid);
    setRenameCollectionModalOpen(true);
  };

  const handleShareCollection = (collection) => {
    dropdownRefs.current[collection.uid]?.hide();
    if (collection.isLoaded === false) {
      toast.error(t('WORKSPACE_HOME.PLEASE_CLONE_THIS_COLLECTION_FIRST_BEFORE'));
      return;
    }

    dispatch(
      mountCollection({
        collectionUid: collection.uid,
        collectionPathname: collection.pathname,
        routejayConfig: collection.routejayConfig
      })
    );

    setSelectedCollectionUid(collection.uid);
    setShareCollectionModalOpen(true);
  };

  const handleRemoveCollection = (collection) => {
    dropdownRefs.current[collection.uid]?.hide();
    if (collection.failedToOpen || collection.notFoundLocally) {
      dispatch(removeCollectionFromWorkspaceAction(workspace.uid, collection.pathname))
        .catch(() => toast.error(t('WORKSPACE_HOME.AN_ERROR_OCCURRED_WHILE_REMOVING_THE')));
      return;
    }
    if (collection.isLoaded === false) {
      toast.error(t('WORKSPACE_HOME.CANNOT_REMOVE_COLLECTIONS_THAT_ARE_NOT'));
      return;
    }
    setSelectedCollectionUid(collection.uid);
    setRemoveCollectionModalOpen(true);
  };

  const handleDeleteCollection = (collection) => {
    dropdownRefs.current[collection.uid]?.hide();
    if (collection.isLoaded === false) {
      toast.error(t('WORKSPACE_HOME.CANNOT_DELETE_COLLECTIONS_THAT_ARE_NOT'));
      return;
    }
    setSelectedCollectionUid(collection.uid);
    setDeleteCollectionModalOpen(true);
  };

  const handleShowInFolder = (collection) => {
    dropdownRefs.current[collection.uid]?.hide();
    dispatch(showInFolder(collection.pathname)).catch((error) => {
      console.error('Error opening the folder', error);
      toast.error(t('COMMON.ERROR_OPENING_THE_FOLDER'));
    });
  };

  const handleConnectGit = (collection) => {
    dropdownRefs.current[collection.uid]?.hide();
    if (collection.isLoaded === false) {
      toast.error(t('WORKSPACE_HOME.CANNOT_CONNECT_A_GIT_REMOTE_TO'));
      return;
    }
    setGitTarget({
      path: collection.pathname,
      name: collection.name,
      remoteUrl: collection.gitRemoteUrl || ''
    });
    setShowConnectGitModal(true);
  };

  const handleRemoveGit = (collection) => {
    dropdownRefs.current[collection.uid]?.hide();
    setGitTarget({
      path: collection.pathname,
      name: collection.name,
      remoteUrl: collection.gitRemoteUrl || ''
    });
    setShowRemoveGitModal(true);
  };

  const handleCopyGitUrl = async (collection) => {
    dropdownRefs.current[collection.uid]?.hide();
    if (!collection.gitRemoteUrl) return;
    try {
      await navigator.clipboard.writeText(collection.gitRemoteUrl);
      toast.success(t('WORKSPACE_HOME.GIT_URL_COPIED'));
    } catch (e) {
      toast.error(t('COMMON.FAILED_TO_COPY_URL'));
    }
  };

  const closeGitModals = () => {
    setShowConnectGitModal(false);
    setShowRemoveGitModal(false);
    setGitTarget(null);
  };

  return (
    <StyledWrapper>
      {renameCollectionModalOpen && selectedCollectionUid && (
        <RenameCollection
          collectionUid={selectedCollectionUid}
          onClose={() => {
            setRenameCollectionModalOpen(false);
            setSelectedCollectionUid(null);
          }}
        />
      )}

      {removeCollectionModalOpen && selectedCollectionUid && (
        <RemoveCollections
          collectionUid={selectedCollectionUid}
          onClose={() => {
            setRemoveCollectionModalOpen(false);
            setSelectedCollectionUid(null);
          }}
        />
      )}

      {deleteCollectionModalOpen && selectedCollectionUid && (
        <DeleteCollection
          collectionUid={selectedCollectionUid}
          workspaceUid={workspace.uid}
          onClose={() => {
            setDeleteCollectionModalOpen(false);
            setSelectedCollectionUid(null);
          }}
        />
      )}

      {shareCollectionModalOpen && selectedCollectionUid && (
        <ShareCollection
          collectionUid={selectedCollectionUid}
          onClose={() => {
            setShareCollectionModalOpen(false);
            setSelectedCollectionUid(null);
          }}
        />
      )}

      {showConnectGitModal && gitTarget && (
        <ConnectGitRemote
          collectionPath={gitTarget.path}
          collectionName={gitTarget.name}
          initialUrl={gitTarget.remoteUrl}
          onClose={closeGitModals}
        />
      )}

      {showRemoveGitModal && gitTarget && (
        <RemoveGitRemote
          collectionPath={gitTarget.path}
          collectionName={gitTarget.name}
          remoteUrl={gitTarget.remoteUrl}
          onClose={closeGitModals}
        />
      )}

      <div className="collections-list">
        {workspaceCollections.length === 0 ? (
          <div className="empty-state">
            <IconBox size={32} strokeWidth={1.5} className="empty-icon" />
            <h3 className="empty-title">{t('WORKSPACE_HOME.NO_COLLECTIONS_YET')}</h3>
            <p className="empty-description">{t('WORKSPACE_HOME.CREATE_YOUR_FIRST_COLLECTION_OR_OPEN')}</p>
          </div>
        ) : (
          workspaceCollections.map((collection, index) => (
            <div
              key={collection.uid || index}
              className="collection-card"
              onClick={(e) => handleOpenCollectionClick(collection, e)}
            >
              <div className="collection-info">
                <div className="collection-header">
                  <div className="collection-name">{collection.name}</div>
                  {!isDefaultWorkspace && collection.isGitBacked && (
                    <StatusBadge
                      status="info"
                      size="xs"
                      leftSection={<IconBrandGit size={11} strokeWidth={2} />}
                    >
                      Git
                    </StatusBadge>
                  )}
                  {collection.failedToOpen && (
                    <StatusBadge status="danger" size="xs">{t('WORKSPACE_HOME.FAILED_TO_OPEN')}</StatusBadge>
                  )}
                  {isNotCloned(collection) && (
                    <StatusBadge status="warning" size="xs">{t('WORKSPACE_HOME.NOT_CLONED')}</StatusBadge>
                  )}
                </div>
                <div className="collection-path">{collection.pathname}</div>
                {!isDefaultWorkspace && collection.isGitBacked && collection.gitRemoteUrl && (
                  <div className="collection-remote" title={collection.gitRemoteUrl}>
                    <IconBrandGit size={12} strokeWidth={1.75} />
                    <span>{collection.gitRemoteUrl}</span>
                  </div>
                )}
              </div>
              <CollectionFacts collection={collection} />
              <div className="collection-menu">
                <Dropdown
                  style="new"
                  placement="bottom-end"
                  onCreate={(ref) => (dropdownRefs.current[collection.uid] = ref)}
                  icon={<IconDots size={18} strokeWidth={1.5} />}
                >
                  <div className="collection-dropdown">
                    {!collection.failedToOpen && !isNotCloned(collection) && (
                      <>
                        <div
                          className="dropdown-item"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRenameCollection(collection);
                          }}
                        >
                          <IconEdit size={16} strokeWidth={1.5} />
                          <span>{t('COMMON.RENAME')}</span>
                        </div>
                        <div
                          className="dropdown-item"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleShareCollection(collection);
                          }}
                        >
                          <IconShare size={16} strokeWidth={1.5} />
                          <span>{t('COMMON.SHARE')}</span>
                        </div>
                        <div
                          className="dropdown-item"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleShowInFolder(collection);
                          }}
                        >
                          <IconFolder size={16} strokeWidth={1.5} />
                          <span>{getRevealInFolderLabel()}</span>
                        </div>
                      </>
                    )}
                    {!collection.failedToOpen && (
                      <>
                        {!isDefaultWorkspace && (
                          <>
                            {collection.isGitBacked && (
                              <div
                                className="dropdown-item"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyGitUrl(collection);
                                }}
                              >
                                <IconCopy size={16} strokeWidth={1.5} />
                                <span>{t('WORKSPACE_HOME.COPY_GIT_URL')}</span>
                              </div>
                            )}
                            {!collection.isGitBacked && collection.isLoaded !== false && (
                              <div
                                className="dropdown-item"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleConnectGit(collection);
                                }}
                              >
                                <IconBrandGit size={16} strokeWidth={1.5} />
                                <span>{t('WORKSPACE_HOME.CONNECT_TO_GIT')}</span>
                              </div>
                            )}
                            {collection.isGitBacked && (
                              <div
                                className="dropdown-item"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveGit(collection);
                                }}
                              >
                                <IconUnlink size={16} strokeWidth={1.5} />
                                <span>{t('WORKSPACE_HOME.REMOVE_GIT_REMOTE')}</span>
                              </div>
                            )}
                          </>
                        )}
                      </>
                    )}
                    <div
                      className="dropdown-item"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveCollection(collection);
                      }}
                    >
                      <IconX size={16} strokeWidth={1.5} />
                      <span>{t('COMMON.REMOVE')}</span>
                    </div>
                    {!collection.failedToOpen && !isNotCloned(collection) && (
                      <div
                        className="dropdown-item delete-item"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteCollection(collection);
                        }}
                      >
                        <IconTrash size={16} strokeWidth={1.5} />
                        <span>{t('COMMON.DELETE')}</span>
                      </div>
                    )}
                  </div>
                </Dropdown>
              </div>
            </div>
          ))
        )}
      </div>
    </StyledWrapper>
  );
};

export default CollectionsList;
