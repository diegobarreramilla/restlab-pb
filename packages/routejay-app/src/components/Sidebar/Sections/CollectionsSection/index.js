import { useState } from 'react';
import toast from 'react-hot-toast';
import get from 'lodash/get';
import { useDispatch, useSelector, useStore } from 'react-redux';
import {
  IconArrowsSort,
  IconDotsVertical,
  IconDownload,
  IconFolder,
  IconPlus,
  IconSearch,
  IconSortAscendingLetters,
  IconSortDescendingLetters,
  IconSquareX,
  IconTerminal2
} from '@tabler/icons';

import { importCollection, importCollectionFromZip } from 'providers/ReduxStore/slices/collections/actions';
import { sortCollections } from 'providers/ReduxStore/slices/collections/index';
import { savePreferences, setIsOpeningCollection, toggleSidebarSearch } from 'providers/ReduxStore/slices/app';
import { createScratchRequest } from 'providers/ReduxStore/slices/workspaces/actions';
import { getWorkspaceCollections } from 'utils/collections';
import { formatIpcError } from 'utils/common/error';
import { selectCollections, selectCollectionSortOrder, selectActiveWorkspace } from 'src/selectors/collections';

import MenuDropdown from 'ui/MenuDropdown';
import ActionIcon from 'ui/ActionIcon';
import ImportCollection from 'components/Sidebar/ImportCollection';
import ImportCollectionLocation from 'components/Sidebar/ImportCollectionLocation';
import BulkImportCollectionLocation from 'components/Sidebar/BulkImportCollectionLocation';
import CloneGitRepository from 'components/Sidebar/CloneGitRespository';
import RemoveCollections from 'components/Sidebar/Collections/Collection/RemoveCollections/index';
import CreateCollection from 'components/Sidebar/CreateCollection';
import PostmanPackageReport from 'components/Sidebar/PostmanPackageReport';
import usePostmanPackagePrompt from 'hooks/usePostmanPackagePrompt';
import WelcomeModal from 'components/WelcomeModal';
import Collections from 'components/Sidebar/Collections';
import SidebarSection from 'components/Sidebar/SidebarSection';
import { openDevtoolsAndSwitchToTerminal } from 'utils/terminal';
import useKeybinding from 'hooks/useKeybinding';
import useKeybindingDisplayText from 'hooks/useKeybindingDisplayText';
import { useTranslation } from 'react-i18next';

const CollectionsSection = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const showSearch = useSelector((state) => state.app.showSidebarSearch);

  const activeWorkspace = useSelector(selectActiveWorkspace);

  const store = useStore();
  const collectionSortOrder = useSelector(selectCollectionSortOrder);
  const preferences = useSelector((state) => state.app.preferences);
  const [collectionsToClose, setCollectionsToClose] = useState([]);

  const [importData, setImportData] = useState(null);
  const [createCollectionModalOpen, setCreateCollectionModalOpen] = useState(false);
  const [importCollectionModalOpen, setImportCollectionModalOpen] = useState(false);
  const [importCollectionLocationModalOpen, setImportCollectionLocationModalOpen] = useState(false);
  const [showCloneGitModal, setShowCloneGitModal] = useState(false);
  const [gitRepositoryUrl, setGitRepositoryUrl] = useState(null);
  const { postmanPackagePrompt, clearPostmanPackagePrompt, handleImportResolved } = usePostmanPackagePrompt();

  // Import collection shortcut
  useKeybinding('importCollection', () => {
    setImportCollectionModalOpen(true);
    return false;
  });
  const getKeybindingDisplayText = useKeybindingDisplayText();

  // Default to true (don't show modal) so that:
  // 1. Existing users who upgrade (no hasSeenWelcomeModal in their prefs) don't see it
  // 2. The modal doesn't flash before preferences are loaded from the electron process
  // Only genuinely new users will have hasSeenWelcomeModal explicitly set to false by onboarding
  const hasSeenWelcomeModal = get(preferences, 'onboarding.hasSeenWelcomeModal', true);
  const showWelcomeModal = !hasSeenWelcomeModal;

  const handleDismissWelcomeModal = () => {
    const updatedPreferences = {
      ...preferences,
      onboarding: {
        ...preferences.onboarding,
        hasSeenWelcomeModal: true
      }
    };
    dispatch(savePreferences(updatedPreferences)).catch(() => {
      toast.error(t('COMMON.FAILED_TO_SAVE_PREFERENCES'));
    });
  };

  const getActiveWorkspaceCollections = () => {
    const state = store.getState();
    return getWorkspaceCollections({
      collections: selectCollections(state),
      workspaces: state.workspaces.workspaces,
      activeWorkspace
    });
  };

  const handleImportCollection = ({ rawData, type, repositoryUrl, ...rest }) => {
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

  const handleToggleSearch = () => {
    dispatch(toggleSidebarSearch());
  };

  const handleSortCollections = () => {
    let order;
    switch (collectionSortOrder) {
      case 'default':
        order = 'alphabetical';
        break;
      case 'alphabetical':
        order = 'reverseAlphabetical';
        break;
      case 'reverseAlphabetical':
        order = 'default';
        break;
      default:
        order = 'default';
        break;
    }
    dispatch(sortCollections({ order }));
  };

  const getSortIcon = () => {
    switch (collectionSortOrder) {
      case 'alphabetical':
        return IconSortDescendingLetters;
      case 'reverseAlphabetical':
        return IconArrowsSort;
      default:
        return IconSortAscendingLetters;
    }
  };

  const getSortLabel = () => {
    switch (collectionSortOrder) {
      case 'alphabetical':
        return t('SIDEBAR.SORT_Z_A');
      case 'reverseAlphabetical':
        return t('SIDEBAR.CLEAR_SORT');
      default:
        return t('SIDEBAR.SORT_A_Z');
    }
  };

  const selectAllCollectionsToClose = () => {
    setCollectionsToClose(getActiveWorkspaceCollections().map((c) => c.uid));
  };

  const clearCollectionsToClose = () => {
    setCollectionsToClose([]);
  };

  const handleOpenCollection = () => {
    dispatch(setIsOpeningCollection(true));
  };

  const handleStartRequest = () => {
    dispatch(createScratchRequest());
  };

  const addDropdownItems = [
    {
      id: 'create',
      leftSection: IconPlus,
      label: t('SIDEBAR.CREATE_COLLECTION'),
      // The full dialog, so the location, the folder and the project's code can be set at once.
      onClick: () => setCreateCollectionModalOpen(true)
    },
    {
      id: 'open',
      leftSection: IconFolder,
      label: t('SIDEBAR.OPEN_COLLECTION'),
      onClick: () => {
        handleOpenCollection();
      }
    },
    {
      id: 'import',
      leftSection: IconDownload,
      label: t('SIDEBAR.IMPORT_COLLECTION'),
      shortcut: getKeybindingDisplayText('importCollection'),
      onClick: () => {
        setImportCollectionModalOpen(true);
      }
    }
  ];

  const actionsDropdownItems = [
    {
      id: 'sort',
      leftSection: getSortIcon(),
      label: getSortLabel(),
      onClick: () => {
        handleSortCollections();
      }
    },
    {
      id: 'close-all',
      leftSection: IconSquareX,
      label: t('SIDEBAR.CLOSE_ALL'),
      onClick: () => {
        selectAllCollectionsToClose();
      }
    },
    {
      id: 'open-in-terminal',
      leftSection: IconTerminal2,
      label: t('SIDEBAR.OPEN_IN_TERMINAL'),
      onClick: () => {
        openDevtoolsAndSwitchToTerminal(dispatch, activeWorkspace?.pathname);
      }
    }
  ];

  const sectionActions = (
    <>
      <ActionIcon
        onClick={handleToggleSearch}
        label={t('SIDEBAR.SEARCH_REQUESTS_2')}
        data-testid="sidebar-search-toggle"
      >
        <IconSearch size={14} stroke={1.5} aria-hidden="true" />
      </ActionIcon>

      <MenuDropdown
        data-testid="collections-header-add-menu"
        items={addDropdownItems}
        placement="bottom-end"
      >
        <ActionIcon
          label={t('SIDEBAR.ADD_NEW_COLLECTION')}
        >
          <IconPlus size={14} stroke={1.5} aria-hidden="true" />
        </ActionIcon>
      </MenuDropdown>

      <MenuDropdown
        data-testid="collections-header-actions-menu"
        items={actionsDropdownItems}
        placement="bottom-end"
      >
        <ActionIcon
          label={t('COMMON.MORE_ACTIONS')}
        >
          <IconDotsVertical size={14} stroke={1.5} aria-hidden="true" />
        </ActionIcon>
      </MenuDropdown>

      {collectionsToClose.length > 0 && (
        <RemoveCollections collectionUids={collectionsToClose} onClose={clearCollectionsToClose} />
      )}
    </>
  );

  return (
    <>
      {showWelcomeModal && (
        <WelcomeModal
          onDismiss={handleDismissWelcomeModal}
          onImportCollection={() => {
            handleDismissWelcomeModal();
            setImportCollectionModalOpen(true);
          }}
          onCreateCollection={() => {
            handleDismissWelcomeModal();
            setCreateCollectionModalOpen(true);
          }}
          onOpenCollection={() => {
            handleDismissWelcomeModal();
            handleOpenCollection();
          }}
          onStartRequest={() => {
            handleDismissWelcomeModal();
            handleStartRequest();
          }}
        />
      )}
      {createCollectionModalOpen && (
        <CreateCollection
          onClose={() => setCreateCollectionModalOpen(false)}
        />
      )}
      {importCollectionModalOpen && (
        <ImportCollection
          onClose={() => setImportCollectionModalOpen(false)}
          handleSubmit={handleImportCollection}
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
      <SidebarSection
        id="collections"
        title={t('COMMON.COLLECTIONS')}
        actions={sectionActions}
      >
        <Collections
          showSearch={showSearch}
          onCreateClick={() => setCreateCollectionModalOpen(true)}
        />
      </SidebarSection>
    </>
  );
};

export default CollectionsSection;
