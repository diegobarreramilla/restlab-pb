import React, { useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { importCollection, importCollectionFromZip } from 'providers/ReduxStore/slices/collections/actions';
import { createScratchRequest } from 'providers/ReduxStore/slices/workspaces/actions';
import { setIsOpeningCollection } from 'providers/ReduxStore/slices/app';
import toast from 'react-hot-toast';
import CreateCollection from 'components/Sidebar/CreateCollection';
import ImportCollection from 'components/Sidebar/ImportCollection';
import ImportCollectionLocation from 'components/Sidebar/ImportCollectionLocation';
import BulkImportCollectionLocation from 'components/Sidebar/BulkImportCollectionLocation';
import CloneGitRepository from 'components/Sidebar/CloneGitRespository';
import PostmanPackageReport from 'components/Sidebar/PostmanPackageReport';
import usePostmanPackagePrompt from 'hooks/usePostmanPackagePrompt';
import Button from 'ui/Button';
import { formatIpcError } from 'utils/common/error';
import { getWorkspaceDisplayName } from 'utils/workspaces';
import CollectionsList from './CollectionsList';
import ComingFromCard, { dismissComingFromCard } from './ComingFromCard';
import WorkspaceDocs from '../WorkspaceDocs';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const WorkspaceOverview = ({ workspace }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { globalEnvironments } = useSelector((state) => state.globalEnvironments);

  const [createCollectionModalOpen, setCreateCollectionModalOpen] = useState(false);
  const [importCollectionModalOpen, setImportCollectionModalOpen] = useState(false);
  const [importCollectionLocationModalOpen, setImportCollectionLocationModalOpen] = useState(false);
  const [importData, setImportData] = useState(null);
  const [showCloneGitModal, setShowCloneGitModal] = useState(false);
  const [gitRepositoryUrl, setGitRepositoryUrl] = useState(null);
  const { postmanPackagePrompt, clearPostmanPackagePrompt, handleImportResolved } = usePostmanPackagePrompt();

  const workspaceCollectionsCount = workspace?.collections?.length || 0;

  const workspaceEnvironmentsCount = globalEnvironments?.length || 0;

  const handleCreateCollection = async () => {
    if (!workspace?.pathname) {
      toast.error(t('WORKSPACE_HOME.WORKSPACE_PATH_NOT_FOUND'));
      return;
    }

    try {
      const { ipcRenderer } = window;
      await ipcRenderer.invoke('renderer:ensure-collections-folder', workspace.pathname);
      setCreateCollectionModalOpen(true);
    } catch (error) {
      console.error('Error ensuring collections folder exists:', error);
      toast.error(t('WORKSPACE_HOME.ERROR_PREPARING_WORKSPACE_FOR_COLLECTION_CREATION'));
    }
  };

  const handleOpenCollection = () => {
    dispatch(setIsOpeningCollection(true));
  };

  const handleQuickRequest = () => {
    dispatch(createScratchRequest());
  };

  const handleImportCollection = () => {
    setImportCollectionModalOpen(true);
  };

  const handleImportCollectionSubmit = ({ rawData, type, repositoryUrl, ...rest }) => {
    setImportCollectionModalOpen(false);

    if (type === 'git-repository') {
      setGitRepositoryUrl(repositoryUrl);
      setShowCloneGitModal(true);
      return;
    }

    setImportData({ rawData, type, ...rest });
    setImportCollectionLocationModalOpen(true);
  };

  const handleImportCollectionLocation = (convertedCollection, collectionLocation, options = {}) => {
    const importAction = options.isZipImport
      ? importCollectionFromZip(convertedCollection.zipFilePath, collectionLocation)
      : importCollection(convertedCollection, collectionLocation, options);

    dispatch(importAction)
      .then((importedItem) => {
        setImportCollectionLocationModalOpen(false);
        setImportData(null);
        handleImportResolved(convertedCollection, importedItem);
        dispatch(dismissComingFromCard()).catch(() => {});
      })
      .catch((err) => {
        console.error(err);
        toast.error(formatIpcError(err) || t('MESSAGES.IMPORT_COLLECTION_FAILED'));
      });
  };

  const handleCloseGitModal = () => {
    setShowCloneGitModal(false);
    setGitRepositoryUrl(null);
  };

  return (
    <StyledWrapper>
      {createCollectionModalOpen && <CreateCollection onClose={() => setCreateCollectionModalOpen(false)} />}
      {importCollectionModalOpen && (
        <ImportCollection
          onClose={() => setImportCollectionModalOpen(false)}
          handleSubmit={handleImportCollectionSubmit}
        />
      )}

      {importCollectionLocationModalOpen && importData && (importData.type !== 'multiple' && importData.type !== 'bulk') && (
        <ImportCollectionLocation
          rawData={importData.rawData}
          format={importData.type}
          sourceUrl={importData.sourceUrl}
          filePath={importData.filePath}
          rawContent={importData.rawContent}
          onClose={() => setImportCollectionLocationModalOpen(false)}
          handleSubmit={handleImportCollectionLocation}
        />
      )}
      {importCollectionLocationModalOpen && importData && (importData.type === 'multiple' || importData.type === 'bulk') && (
        <BulkImportCollectionLocation
          importData={importData}
          onClose={() => setImportCollectionLocationModalOpen(false)}
          handleSubmit={handleImportCollectionLocation}
        />
      )}
      {showCloneGitModal && (
        <CloneGitRepository
          onClose={handleCloseGitModal}
          onFinish={handleCloseGitModal}
          collectionRepositoryUrl={gitRepositoryUrl}
        />
      )}
      {postmanPackagePrompt && (
        <PostmanPackageReport
          key={postmanPackagePrompt.collectionPath}
          report={postmanPackagePrompt.report}
          collectionPath={postmanPackagePrompt.collectionPath}
          onClose={clearPostmanPackagePrompt}
        />
      )}

      <div className="overview-layout">
        <div className="overview-main">
          <header className="overview-header">
            <div>
              <h1>{getWorkspaceDisplayName(workspace)}</h1>
              <p className="stats-row">
                <span className="stat-item">
                  <span className="stat-value">{workspaceCollectionsCount}</span> <span className="stat-label">{t('WORKSPACE_HOME.COLLECTIONS_WORD', { count: workspaceCollectionsCount })}</span>
                </span>
                <span className="stat-item">
                  <span className="stat-value">{workspaceEnvironmentsCount}</span> <span className="stat-label">{t('WORKSPACE_HOME.ENVIRONMENTS_WORD', { count: workspaceEnvironmentsCount })}</span>
                </span>
              </p>
            </div>
            <div className="quick-request-section" data-testid="quick-request-section">
              <Button color="primary" data-testid="quick-request-button" onClick={handleQuickRequest}>
                {t('WORKSPACE_HOME.NEW_QUICK_REQUEST')}
              </Button>
              <p>{t('WORKSPACE_HOME.SEND_A_REQUEST_WITHOUT_CREATING_A')}</p>
            </div>
          </header>

          <ComingFromCard onImport={handleImportCollection} />

          <section className="collections-section">
            <div className="collections-title">
              <h2>{t('COMMON.COLLECTIONS')}</h2>
              <div className="quick-actions-buttons">
                <button type="button" onClick={handleCreateCollection}>{t('COMMON.CREATE_COLLECTION')}</button>
                <button type="button" onClick={handleOpenCollection}>{t('COMMON.OPEN_COLLECTION')}</button>
                <button type="button" onClick={handleImportCollection}>{t('COMMON.IMPORT_COLLECTION')}</button>
              </div>
            </div>
            <CollectionsList workspace={workspace} />
          </section>
        </div>

        <div className="overview-docs">
          <WorkspaceDocs key={workspace?.uid} workspace={workspace} />
        </div>
      </div>
    </StyledWrapper>
  );
};

export default WorkspaceOverview;
