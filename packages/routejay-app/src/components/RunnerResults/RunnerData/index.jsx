import React from 'react';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { IconFileSpreadsheet, IconX } from '@tabler/icons';
import { chooseRunData } from 'providers/ReduxStore/slices/collections/actions';
import { updateRunnerData } from 'providers/ReduxStore/slices/collections';
import path from 'utils/common/path';

const RunnerData = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { filePath, columns = [], rowCount, iterationCount } = collection.runnerData || {};

  const update = (data) => dispatch(updateRunnerData({ collectionUid: collection.uid, data }));
  const onCountChange = (event) => {
    const count = parseInt(event.target.value, 10);
    update({ iterationCount: count > 0 ? count : null });
  };

  return (
    <>
      <label>{t('RUNNER_RESULTS.DATA_FILE')}</label>
      {filePath ? (
        <div className="runner-data-file mt-2" data-testid="runner-data-file">
          <div className="flex items-center gap-2">
            <IconFileSpreadsheet size={16} strokeWidth={1.5} className="flex-shrink-0" />
            <span className="truncate" title={filePath}>{path.basename(filePath)}</span>
            <span className="text-muted whitespace-nowrap">{t('RUNNER_RESULTS.DATA_ROWS', { count: rowCount })}</span>
            <button
              type="button"
              className="flex-shrink-0"
              title={t('RUNNER_RESULTS.REMOVE_DATA_FILE')}
              aria-label={t('RUNNER_RESULTS.REMOVE_DATA_FILE')}
              data-testid="runner-data-remove"
              onClick={() => update({ filePath: null, columns: [], rowCount: null })}
            >
              <IconX size={14} strokeWidth={1.5} />
            </button>
          </div>
          <div className="text-muted text-xs mt-1 break-words">{columns.map((name) => `{{${name}}}`).join('  ')}</div>
        </div>
      ) : (
        <div className="mt-1">
          <button type="button" className="text-link hover:underline" data-testid="runner-data-choose" onClick={() => dispatch(chooseRunData(collection.uid))}>
            {t('RUNNER_RESULTS.CHOOSE_DATA_FILE')}
          </button>
          <div className="text-muted text-xs mt-1">{t('RUNNER_RESULTS.DATA_FILE_HINT')}</div>
        </div>
      )}

      <label className="block mt-3" htmlFor="runner-iterations">{filePath ? t('RUNNER_RESULTS.ROWS_TO_RUN') : t('RUNNER_RESULTS.ITERATIONS')}</label>
      <input
        id="runner-iterations"
        type="number"
        min="1"
        max={filePath ? rowCount : undefined}
        className="block textbox w-full mt-2"
        placeholder={filePath ? t('RUNNER_RESULTS.ALL_ROWS', { count: rowCount }) : '1'}
        data-testid="runner-iterations-input"
        value={iterationCount ?? ''}
        onChange={onCountChange}
      />
    </>
  );
};

export default RunnerData;
