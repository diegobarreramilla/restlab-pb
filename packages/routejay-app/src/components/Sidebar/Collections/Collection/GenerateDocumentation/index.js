import React, { useCallback, useMemo, useState, Fragment } from 'react';
import { useSelector } from 'react-redux';
import { cloneDeep } from 'lodash';
import * as FileSaver from 'file-saver';
import toast from 'react-hot-toast';
import { IconBook, IconCheck, IconAlertTriangle, IconLoader2 } from '@tabler/icons';

import Modal from 'components/Modal';
import Portal from 'components/Portal';
import StyledWrapper from './StyledWrapper';
import CollectionVersionInfo from './CollectionVersionInfo';
import EnvironmentSelectionList from './EnvironmentSelectionList';
import Advanced from './Advanced';
import useCollectionGitRemoteUrl from 'hooks/useCollectionGitRemoteUrl';
import { transformCollectionToSaveToExportAsFile, findCollectionByUid, areItemsLoading, sortItemsBySidebarOrder, getCollectionItemCounts, getCollectionVersion, getUniqueTagsFromItems, getTreePathFromCollectionToItem, findItemInCollection } from 'utils/collections/index';
import { routejayToOpenCollection } from '@routejay/converters';
import { generateApiDocs, getApiDocsFileName, selectDocsItems, utils } from '@routejay/common';
import { useTranslation } from 'react-i18next';

const FEATURE_KEYS = ['MESSAGES.DOCS_STANDALONE', 'MESSAGES.DOCS_EXPLORE', 'MESSAGES.DOCS_SECRETS'];

const CollectionNotFound = ({ onClose }) => {
  const { t } = useTranslation();
  return (
    <Portal>
      <Modal size="md" title={t('SIDEBAR.GENERATE_DOCUMENTATION')} confirmText={t('COMMON.CLOSE')} handleConfirm={onClose} hideCancel>
        <StyledWrapper>
          <div className="flex items-center gap-2 text-warning">
            <IconAlertTriangle size={16} className="shrink-0" />
            <span>{t('SIDEBAR.COLLECTION_NOT_FOUND_IT_MAY_HAVE')}</span>
          </div>
        </StyledWrapper>
      </Modal>
    </Portal>
  );
};

const NO_TAGS = { include: [], exclude: [] };

// An environment may take variables from another one the page does not carry
const withInheritedVariables = (environments, environment) =>
  utils.resolveEnvironmentInheritance({ environments, targetEnvironment: environment, merge: true });

const GenerateDocumentation = ({ onClose, collectionUid, folderUid }) => {
  const { t } = useTranslation();
  const collection = useSelector((state) =>
    findCollectionByUid(state.collections.collections, collectionUid)
  );

  const isLoading = useMemo(
    () => (collection ? areItemsLoading(collection) : false),
    [collection]
  );

  const currentVersion = getCollectionVersion(collection);

  const environments = useMemo(() => collection?.environments || [], [collection?.environments]);

  // Track *selected* environments, starting empty, so nothing is included by default.
  const [selectedEnvUidsSet, setSelectedEnvUidsSet] = useState(() => new Set());
  const selectedEnvUids = useMemo(
    () => environments.filter((env) => selectedEnvUidsSet.has(env.uid)).map((env) => env.uid),
    [environments, selectedEnvUidsSet]
  );

  const toggleEnv = useCallback((uid) => {
    setSelectedEnvUidsSet((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) {
        next.delete(uid);
      } else {
        next.add(uid);
      }
      return next;
    });
  }, []);

  const toggleAllEnvs = useCallback(
    (selectAll) => setSelectedEnvUidsSet(selectAll ? new Set(environments.map((env) => env.uid)) : new Set()),
    [environments]
  );

  const availableTags = useMemo(
    () => getUniqueTagsFromItems(collection?.items || [], { includeDrafts: false }),
    [collection?.items]
  );
  const [filterByTags, setFilterByTags] = useState(false);
  const [docTags, setDocTags] = useState({ include: [], exclude: [] });
  const [includeGitLink, setIncludeGitLink] = useState(true);
  const [tryIt, setTryIt] = useState(true);
  const [includeScripts, setIncludeScripts] = useState(false);
  const [includeGlobals, setIncludeGlobals] = useState(false);
  const { globalEnvironments, activeGlobalEnvironmentUid } = useSelector((state) => state.globalEnvironments);
  const globalEnvironment = globalEnvironments?.find((environment) => environment.uid === activeGlobalEnvironmentUid);

  const folderPath = useMemo(() => {
    const folder = folderUid && collection ? findItemInCollection(collection, folderUid) : null;
    return folder ? getTreePathFromCollectionToItem(collection, folder).map((item) => item.name) : [];
  }, [collection, folderUid]);

  const activeTags = useMemo(
    () => (filterByTags ? docTags : NO_TAGS),
    [filterByTags, docTags]
  );

  const { folderCount, requestCount } = useMemo(
    () => getCollectionItemCounts(
      selectDocsItems(sortItemsBySidebarOrder(collection?.items || []), { tags: activeTags, folderPath })
    ),
    [collection?.items, activeTags, folderPath]
  );

  const { gitCollectionUrl, isResolved: gitUrlLoaded } = useCollectionGitRemoteUrl(collection?.pathname);
  const hasGitUrl = gitUrlLoaded && Boolean(gitCollectionUrl);

  const handleGenerate = useCallback(async () => {
    try {
      const viewer = await import('@routejay/common/api-docs-viewer');
      const collectionCopy = cloneDeep(collection);

      // Match the sidebar's ordering (folders then requests, by seq, at every depth)
      // so the generated docs read in the same order as the collection tree.
      collectionCopy.items = sortItemsBySidebarOrder(collectionCopy.items);

      collectionCopy.environments = (collectionCopy.environments || [])
        .filter((env) => selectedEnvUidsSet.has(env.uid))
        .map((env) => withInheritedVariables(collection.environments, env));

      const transformedCollection = transformCollectionToSaveToExportAsFile(collectionCopy);

      const { content, hiddenSecrets } = generateApiDocs(
        transformedCollection,
        {
          tags: activeTags,
          gitCollectionUrl: includeGitLink ? gitCollectionUrl : undefined,
          collectionVersion: currentVersion,
          exportedAt: new Date().toISOString(),
          folderPath,
          tryIt,
          includeScripts,
          globalVariables: includeGlobals && globalEnvironment
            ? withInheritedVariables(globalEnvironments, globalEnvironment).variables
            : undefined,
          viewer
        },
        { routejayToOpenCollection }
      );

      const fileName = getApiDocsFileName([collection.name, ...folderPath].join(' - '));
      FileSaver.saveAs(new Blob([content], { type: 'text/html' }), fileName);

      toast.success(hiddenSecrets > 0
        ? t('SIDEBAR.DOCS_GENERATED_WITHOUT_SECRETS', { count: hiddenSecrets })
        : t('SIDEBAR.DOCUMENTATION_GENERATED_SUCCESSFULLY'));
      onClose();
    } catch (error) {
      console.error('Error generating documentation:', error);
      toast.error(t('SIDEBAR.FAILED_TO_GENERATE_DOCUMENTATION'));
    }
  }, [collection, onClose, currentVersion, selectedEnvUidsSet, activeTags, includeGitLink, gitCollectionUrl, folderPath, tryIt, includeScripts, includeGlobals, globalEnvironment, globalEnvironments, t]);

  if (!collection) {
    return <CollectionNotFound onClose={onClose} />;
  }

  return (
    <Portal>
      <Modal
        size="md"
        title={t('SIDEBAR.GENERATE_DOCUMENTATION')}
        confirmText={isLoading ? 'Loading...' : t('SIDEBAR.GENERATE')}
        cancelText={t('COMMON.CANCEL')}
        handleConfirm={isLoading ? undefined : handleGenerate}
        handleCancel={onClose}
        confirmDisabled={isLoading || (includeGitLink && !gitUrlLoaded)}
      >
        <StyledWrapper>
          {isLoading ? (
            <div className="flex items-center justify-center gap-3 py-8">
              <IconLoader2 size={20} className="animate-spin" aria-hidden="true" />
              <span>{t('SIDEBAR.LOADING_COLLECTION')}</span>
            </div>
          ) : (
            <div className="content">
              <h3 className="title flex items-center gap-2 mt-2 font-medium">
                <IconBook size={18} aria-hidden="true" />
                <span>{t('SIDEBAR.INTERACTIVE_API_DOCUMENTATION')}</span>
              </h3>
              <p className="description mb-4">
                {t('SIDEBAR.GENERATE_A_STANDALONE_HTML_FILE_THAT')}
              </p>

              <ul className="features flex flex-col list-none gap-2 p-0 mb-4">
                {FEATURE_KEYS.map((key) => t(key)).map((feature) => (
                  <li key={feature} className="flex items-center gap-2.5">
                    <IconCheck size={16} className="check-icon flex-shrink-0" aria-hidden="true" />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="config-card mb-4">
                <CollectionVersionInfo name={[collection.name, ...folderPath].join(' / ')} version={currentVersion} folderCount={folderCount} requestCount={requestCount} environmentCount={environments.length} />
                {environments.length > 0 && (
                  <Fragment>
                    <div className="card-divider" />
                    <div className="env-section">
                      <EnvironmentSelectionList
                        title={t('SIDEBAR.ENVIRONMENTS_TO_INCLUDE')}
                        environments={environments}
                        selectedUids={selectedEnvUids}
                        onToggle={toggleEnv}
                        onToggleAll={toggleAllEnvs}
                      />
                    </div>
                  </Fragment>
                )}

                <div className="card-divider" />
                <Advanced
                  filterByTags={filterByTags}
                  onFilterModeChange={setFilterByTags}
                  tags={docTags}
                  availableTags={availableTags}
                  onTagsChange={setDocTags}
                  includeGitLink={includeGitLink}
                  onGitLinkToggle={() => setIncludeGitLink((prev) => !prev)}
                  hasGitUrl={hasGitUrl}
                  tryIt={tryIt}
                  onTryItToggle={() => setTryIt((prev) => !prev)}
                  includeScripts={includeScripts}
                  onScriptsToggle={() => setIncludeScripts((prev) => !prev)}
                  globalEnvironmentName={globalEnvironment?.name}
                  includeGlobals={includeGlobals}
                  onGlobalsToggle={() => setIncludeGlobals((prev) => !prev)}
                />
              </div>

              <p className="note m-0">
                {t('SIDEBAR.THE_GENERATED_FILE_IS_SELF_CONTAINED')}
              </p>
            </div>
          )}
        </StyledWrapper>
      </Modal>
    </Portal>
  );
};

export default GenerateDocumentation;
