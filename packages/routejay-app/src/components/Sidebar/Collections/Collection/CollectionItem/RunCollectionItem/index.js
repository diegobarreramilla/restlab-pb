import React, { useMemo, useState } from 'react';
import get from 'lodash/get';
import { uuid } from 'utils/common';
import Modal from 'components/Modal';
import { useDispatch, useSelector } from 'react-redux';
import useClearStoredRunnerExchanges from 'hooks/useClearStoredRunnerExchanges';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { runCollectionFolder } from 'providers/ReduxStore/slices/collections/actions';
import { flattenItems } from 'utils/collections';
import StyledWrapper from './StyledWrapper';
import { areItemsLoading } from 'utils/collections';
import RunnerTags from 'components/RunnerResults/RunnerTags/index';
import { getEffectiveTagsForItem, getRequestItemsForCollectionRun } from 'utils/collections/index';
import Button from 'ui/Button';
import { useTranslation } from 'react-i18next';

// stable reference, so an unset runnerTags doesn't invalidate the run counts on every render
const NO_RUNNER_TAGS = { include: [], exclude: [] };

const RunCollectionItem = ({ collectionUid, item, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [delay, setDelay] = useState('');

  const collection = useSelector((state) => state.collections.collections?.find((c) => c.uid === collectionUid));
  const isCollectionRunInProgress = collection?.runnerResult?.info?.status && (collection?.runnerResult?.info?.status !== 'ended');

  // tags for the collection run
  const tags = get(collection, 'runnerTags', NO_RUNNER_TAGS);

  const clearStoredRunnerExchanges = useClearStoredRunnerExchanges(collection.uid);

  const onSubmit = async (recursive) => {
    dispatch(
      addTab({
        uid: uuid(),
        collectionUid: collection.uid,
        type: 'collection-runner'
      })
    );
    if (!isCollectionRunInProgress) {
      await clearStoredRunnerExchanges();
      dispatch(runCollectionFolder(collection.uid, item ? item.uid : null, recursive, delay ? Number(delay) : null, tags));
    }
    onClose();
  };

  const handleViewRunner = (e) => {
    e.preventDefault();
    dispatch(
      addTab({
        uid: uuid(),
        collectionUid: collection.uid,
        type: 'collection-runner'
      })
    );
    onClose();
  };

  const isFolderLoading = areItemsLoading(item);

  const items = item ? item.items : collection.items;

  // two full tree walks, so they are held across the re-renders driven by the delay input
  const requestCounts = useMemo(() => {
    const inheritedTags = item ? getEffectiveTagsForItem(collection, item) : [];
    return {
      recursiveRun: getRequestItemsForCollectionRun({ recursive: true, tags, items, inheritedTags }).length,
      folderRun: getRequestItemsForCollectionRun({ recursive: false, tags, items, inheritedTags }).length
    };
  }, [collection, item, items, tags]);

  const shouldDisableRecursiveFolderRun = requestCounts.recursiveRun <= 0;
  const shouldDisableFolderRun = requestCounts.folderRun <= 0;

  return (
    <StyledWrapper>
      <Modal size="md" title={t('SIDEBAR.COLLECTION_RUNNER')} hideFooter={true} handleCancel={onClose}>
        <div>
          <div className="mb-1" data-testid="folder-run-count">
            <span className="font-medium">{t('SIDEBAR.RUN')}</span>
            <span className="ml-1 text-xs">({requestCounts.folderRun} {' '}{t('SIDEBAR.REQUESTS')}</span>
          </div>
          <div className="mb-3 description">{t('SIDEBAR.THIS_WILL_ONLY_RUN_THE_REQUESTS')}</div>
          <div className="mb-1" data-testid="folder-recursive-run-count">
            <span className="font-medium">{t('SIDEBAR.RECURSIVE_RUN')}</span>
            <span className="ml-1 text-xs">({requestCounts.recursiveRun} {' '}{t('SIDEBAR.REQUESTS')}</span>
          </div>
          <div className={`description ${isFolderLoading ? 'mb-2' : 'mb-6'}`}>{t('SIDEBAR.THIS_WILL_RUN_ALL_THE_REQUESTS')}</div>
          {isFolderLoading ? <div className="mb-8 warning">{t('SIDEBAR.REQUESTS_IN_THIS_FOLDER_ARE_STILL')}</div> : null}
          {isCollectionRunInProgress ? <div className="mb-6 warning">{t('SIDEBAR.A_COLLECTION_RUN_IS_ALREADY_IN')}</div> : null}

          <hr className="divider" />

          {/* Timings */}
          <div className="flex flex-col items-start gap-2 mb-8">
            <label htmlFor="runner-delay" className="block text-sm">{t('SIDEBAR.DELAY_BETWEEN_REQUESTS_MS')}</label>
            <input
              id="runner-delay"
              type="number"
              className="textbox w-1/2"
              placeholder="e.g. 5"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
              value={delay}
              onChange={(e) => setDelay(e.target.value)}
            />
          </div>

          {/* Tags for the collection run */}
          <RunnerTags collectionUid={collection.uid} className="mb-6" />

          <div className="flex justify-end routejay-modal-footer">
            <Button type="button" color="secondary" variant="ghost" onClick={onClose} className="mr-3">
              {t('COMMON.CANCEL')}
            </Button>
            {
              isCollectionRunInProgress
                ? (
                    <Button type="submit" onClick={handleViewRunner}>
                      {t('SIDEBAR.VIEW_RUN')}
                    </Button>
                  )
                : (
                    <>
                      <Button type="submit" disabled={shouldDisableRecursiveFolderRun} onClick={() => onSubmit(true)} className="mr-3">
                        {t('SIDEBAR.RECURSIVE_RUN')}
                      </Button>
                      <Button type="submit" disabled={shouldDisableFolderRun} onClick={() => onSubmit(false)}>
                        {t('SIDEBAR.RUN')}
                      </Button>
                    </>
                  )
            }
          </div>
        </div>
      </Modal>
    </StyledWrapper>
  );
};

export default RunCollectionItem;
