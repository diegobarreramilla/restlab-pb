import React, { useCallback, useRef } from 'react';
import { TableVirtuoso } from 'react-virtuoso';
import { IconTrash } from '@tabler/icons';
import MultiLineEditor from 'components/MultiLineEditor/index';
import DotEnvErrorMessage from './DotEnvErrorMessage';
import { MIN_TABLE_HEIGHT, ROWS_KEPT_BELOW_VIEW } from './utils';
import { AUTOCOMPLETE_TRIGGER } from 'utils/common/constants';
import { useTranslation } from 'react-i18next';

const TableRow = React.memo(({ children, item }) => (
  <tr key={item.uid} data-testid={`dotenv-var-row-${item.name}`}>{children}</tr>
), (prevProps, nextProps) => {
  const prevUid = prevProps?.item?.uid;
  const nextUid = nextProps?.item?.uid;
  return prevUid === nextUid && prevProps.children === nextProps.children;
});

const DotEnvTableView = ({
  formik,
  theme,
  showValueColumn,
  tableHeight,
  onHeightChange,
  onNameChange,
  onNameBlur,
  onNameKeyDown,
  onRemoveVar,
  onSave,
  onReset,
  isSaving
}) => {
  const { t } = useTranslation();
  const handleTotalHeightChanged = useCallback((h) => {
    onHeightChange(h);
  }, [onHeightChange]);

  // Use refs for stable access to formik values in callbacks
  const formikRef = useRef(formik);
  formikRef.current = formik;

  // Don't memoize itemContent - TableVirtuoso handles this internally
  // and we need fresh access to formik values
  const itemContent = (index, variable) => {
    const currentFormik = formikRef.current;
    const isLastRow = index === currentFormik.values.length - 1;
    const isEmptyRow = !variable.name || variable.name.trim() === '';
    const isLastEmptyRow = isLastRow && isEmptyRow;

    return (
      <>
        <td>
          <div className="flex items-center">
            <input
              type="text"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
              className="mousetrap"
              id={`${index}.name`}
              name={`${index}.name`}
              data-testid="dotenv-var-name-input"
              value={variable.name}
              placeholder={isLastEmptyRow ? t('COMMON.NAME') : ''}
              onChange={(e) => onNameChange(index, e)}
              onBlur={() => onNameBlur(index)}
              onKeyDown={(e) => onNameKeyDown(index, e)}
            />
            <DotEnvErrorMessage formik={currentFormik} name={`${index}.name`} index={index} />
          </div>
        </td>
        {showValueColumn && (
          <td className="flex flex-row flex-nowrap items-center">
            <div className="overflow-hidden grow w-full relative">
              <MultiLineEditor
                theme={theme}
                name={`${index}.value`}
                value={variable.value}
                placeholder={isLastEmptyRow ? t('COMMON.VALUE') : ''}
                onChange={(newValue) => currentFormik.setFieldValue(`${index}.value`, newValue, true)}
                onSave={onSave}
                variableAutocomplete={AUTOCOMPLETE_TRIGGER.DOUBLE_BRACE}
              />
            </div>
          </td>
        )}
        <td className="delete-col">
          {!isLastEmptyRow && (
            <button
              type="button"
              aria-label={t('ENVIRONMENTS.DELETE_VARIABLE')}
              onClick={() => onRemoveVar(variable.uid)}
            >
              <IconTrash strokeWidth={1.5} size={18} />
            </button>
          )}
        </td>
      </>
    );
  };

  return (
    <>
      <TableVirtuoso
        className="table-container"
        style={{ height: tableHeight || MIN_TABLE_HEIGHT }}
        components={{ TableRow }}
        data={formik.values}
        totalListHeightChanged={handleTotalHeightChanged}
        fixedHeaderContent={() => (
          <tr>
            <td>{t('COMMON.NAME')}</td>
            {showValueColumn && <td>{t('COMMON.VALUE')}</td>}
            <td className="delete-col"></td>
          </tr>
        )}
        fixedItemHeight={35}
        increaseViewportBy={ROWS_KEPT_BELOW_VIEW}
        computeItemKey={(index, variable) => variable.uid}
        itemContent={itemContent}
      />
      <div className="button-container">
        <div className="flex items-center">
          <button type="button" className="submit" onClick={onSave} disabled={isSaving} data-testid="save-dotenv">
            {isSaving ? 'Saving...' : t('COMMON.SAVE')}
          </button>
          <button type="button" className="submit reset ml-2" onClick={onReset} disabled={isSaving} data-testid="reset-dotenv">
            {t('COMMON.RESET')}
          </button>
        </div>
      </div>
    </>
  );
};

export default DotEnvTableView;
