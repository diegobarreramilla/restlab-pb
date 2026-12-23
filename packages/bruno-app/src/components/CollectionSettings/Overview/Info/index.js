import React from 'react';
import { getTotalRequestCountInCollection } from 'utils/collections/';
import { IconFolder, IconWorld, IconApi, IconShare, IconBook, IconTag } from '@tabler/icons';
import { areItemsLoading, getItemsLoadStats, getCollectionVersion, countInvalidItems } from 'utils/collections/index';
import { useRef, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import ShareCollection from 'components/ShareCollection/index';
import ChangeCollectionVersion from 'components/Sidebar/Collections/Collection/ChangeCollectionVersion';
import ToolHint from 'components/ToolHint';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import StyledWrapper from './StyledWrapper';
import Migration from '../Migration';
import { lazyScreen } from 'utils/lazy-screen';
import { useTranslation } from 'react-i18next';

const GenerateDocumentation = lazyScreen(() => import('components/Sidebar/Collections/Collection/GenerateDocumentation'));

const Info = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const totalRequestsInCollection = getTotalRequestCountInCollection(collection);
  const invalidItemCount = countInvalidItems(collection.items);

  const isCollectionLoading = areItemsLoading(collection);
  const { loading: itemsLoadingCount, total: totalItems } = getItemsLoadStats(collection);
  const [showShareCollectionModal, toggleShowShareCollectionModal] = useState(false);
  const [showGenerateDocumentationModal, setShowGenerateDocumentationModal] = useState(false);
  const [showChangeVersionModal, setShowChangeVersionModal] = useState(false);
  const [isVersionOverflowing, setIsVersionOverflowing] = useState(false);

  const collectionVersion = getCollectionVersion(collection);

  const versionRef = useRef(null);

  const handleVersionHover = () => {
    const el = versionRef.current;
    if (el) setIsVersionOverflowing(el.scrollWidth > el.clientWidth);
  };

  const globalEnvironments = useSelector((state) => state.globalEnvironments.globalEnvironments);

  const collectionEnvironmentCount = collection.environments?.length || 0;
  const globalEnvironmentCount = globalEnvironments?.length || 0;

  const handleToggleShowShareCollectionModal = (value) => (e) => {
    toggleShowShareCollectionModal(value);
  };

  return (
    <StyledWrapper className="w-full flex flex-col h-fit">
      <div className="rounded-lg py-6">
        <div className="grid gap-5">
          {/* Location Row */}
          <div className="flex items-start">
            <div className="icon-box location flex-shrink-0 p-3 rounded-lg">
              <IconFolder className="w-5 h-5" stroke={1.5} />
            </div>
            <div className="ml-4">
              <div className="font-medium">{t('COMMON.LOCATION')}</div>
              <div className="mt-1 text-muted break-all">
                {collection.pathname}
              </div>
            </div>
          </div>

          <div className="flex items-start group cursor-pointer" onClick={() => setShowChangeVersionModal(true)} data-testid="info-version-row">
            <div className="icon-box version flex-shrink-0 p-3 rounded-lg">
              <IconTag className="w-5 h-5" stroke={1.5} />
            </div>
            <div className="ml-4 h-full flex flex-col justify-start">
              <div className="font-medium h-fit my-auto">{t('COLLECTION_SETTINGS.VERSION')}</div>
              <div className="flex flex-wrap items-center gap-2">
                {collectionVersion ? (
                  <ToolHint
                    text={collectionVersion}
                    toolhintId={`info-version-value-${collection.uid}`}
                    hidden={!isVersionOverflowing}
                    place="top"
                    tooltipStyle={{ maxWidth: '320px', whiteSpace: 'normal', wordBreak: 'break-all' }}
                    className="version-value-wrap"
                  >
                    <span
                      ref={versionRef}
                      className="text-muted version-value"
                      onMouseEnter={handleVersionHover}
                      data-testid="info-version-value"
                    >
                      {collectionVersion}
                    </span>
                  </ToolHint>
                ) : (
                  <span className="text-muted italic" data-testid="info-version-value">{t('COLLECTION_SETTINGS.NOT_SET')}</span>
                )}
                <span className="group-hover:underline text-link" data-testid="info-version-change">{t('COLLECTION_SETTINGS.CHANGE')}</span>
              </div>
            </div>
          </div>
          {showChangeVersionModal && <ChangeCollectionVersion collectionUid={collection.uid} onClose={() => setShowChangeVersionModal(false)} />}

          {/* Environments Row */}
          <div className="flex items-start">
            <div className="icon-box environments flex-shrink-0 p-3 rounded-lg">
              <IconWorld className="w-5 h-5" stroke={1.5} />
            </div>
            <div className="ml-4">
              <div className="font-medium">{t('COMMON.ENVIRONMENTS')}</div>
              <div className="mt-1 flex flex-col gap-1">
                <button
                  type="button"
                  className="text-link cursor-pointer hover:underline text-left bg-transparent"
                  onClick={() => {
                    dispatch(
                      addTab({
                        uid: `${collection.uid}-environment-settings`,
                        collectionUid: collection.uid,
                        type: 'environment-settings'
                      })
                    );
                  }}
                >
                  {t('COLLECTION_SETTINGS.COLLECTION_ENVIRONMENT_COUNT', { count: collectionEnvironmentCount })}
                </button>
                <button
                  type="button"
                  className="text-link cursor-pointer hover:underline text-left bg-transparent"
                  onClick={() => {
                    dispatch(
                      addTab({
                        uid: `${collection.uid}-global-environment-settings`,
                        collectionUid: collection.uid,
                        type: 'global-environment-settings'
                      })
                    );
                  }}
                >
                  {t('COLLECTION_SETTINGS.GLOBAL_ENVIRONMENT_COUNT', { count: globalEnvironmentCount })}
                </button>
              </div>
            </div>
          </div>

          {/* Requests Row */}
          <div className="flex items-start">
            <div className="icon-box requests flex-shrink-0 p-3 rounded-lg">
              <IconApi className="w-5 h-5" stroke={1.5} />
            </div>
            <div className="ml-4">
              <div className="font-medium">{t('COMMON.REQUESTS')}</div>
              <div className="mt-1 text-muted">
                {
                  isCollectionLoading ? t('COLLECTION_SETTINGS.REQUESTS_LOADED', { loaded: totalItems - itemsLoadingCount, count: totalItems }) : t('COLLECTION_SETTINGS.REQUESTS_IN_COLLECTION', { count: totalRequestsInCollection })
                }
                {invalidItemCount > 0 ? (
                  <span data-testid="info-invalid-files-count">
                    {' '}· {t('COLLECTION_SETTINGS.INVALID_COUNT', { count: invalidItemCount })}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-start group cursor-pointer" onClick={handleToggleShowShareCollectionModal(true)}>
            <div className="icon-box share flex-shrink-0 p-3 rounded-lg">
              <IconShare className="w-5 h-5" stroke={1.5} />
            </div>
            <div className="ml-4 h-full flex flex-col justify-start">
              <div className="font-medium h-fit my-auto">{t('COMMON.SHARE')}</div>
              <div className="group-hover:underline text-link">
                {t('COLLECTION_SETTINGS.SHARE_COLLECTION')}
              </div>
            </div>
          </div>
          {showShareCollectionModal && <ShareCollection collectionUid={collection.uid} onClose={handleToggleShowShareCollectionModal(false)} />}

          <div className="flex items-start group cursor-pointer" onClick={() => setShowGenerateDocumentationModal(true)}>
            <div className="icon-box generate-docs flex-shrink-0 p-3 rounded-lg">
              <IconBook className="w-5 h-5" stroke={1.5} />
            </div>
            <div className="ml-4 h-full flex flex-col justify-start">
              <div className="font-medium h-fit my-auto">{t('COMMON.DOCUMENTATION')}</div>
              <div className="group-hover:underline text-link">
                {t('COLLECTION_SETTINGS.GENERATE_DOCS')}
              </div>
            </div>
          </div>
          {showGenerateDocumentationModal && (
            <GenerateDocumentation collectionUid={collection.uid} onClose={() => setShowGenerateDocumentationModal(false)} />
          )}

          <Migration collection={collection} />
        </div>
      </div>
    </StyledWrapper>
  );
};

export default Info;
