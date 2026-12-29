import React from 'react';
import MultiLineEditor from 'components/MultiLineEditor';
import { AUTOCOMPLETE_TRIGGER } from 'utils/common/constants';
import i18n from 'src/i18n';

export const createDescriptionColumn = ({
  theme,
  onSave,
  onRun,
  collection,
  item,
  nameFromRowIndex = false,
  onDescriptionChange,
  readOnly
}) => ({
  key: 'description',
  name: i18n.t('COMMON.DESCRIPTION'),
  placeholder: i18n.t('COMMON.DESCRIPTION'),
  width: '25%',
  readOnly,
  render: ({ row, value, onChange, rowIndex, isLastEmptyRow }) => (
    <MultiLineEditor
      value={value || ''}
      theme={theme}
      onSave={onSave}
      readOnly={readOnly}
      onChange={
        onDescriptionChange
          ? (newValue) => onDescriptionChange(newValue, { row, onChange })
          : onChange
      }
      placeholder={(isLastEmptyRow && !value) ? i18n.t('COMMON.DESCRIPTION') : ''}
      {...(onRun ? { onRun } : {})}
      {...(collection ? { collection } : {})}
      {...(item ? { item } : {})}
      {...(nameFromRowIndex && rowIndex !== undefined ? { name: `${rowIndex}.description` } : {})}
      variableAutocomplete={AUTOCOMPLETE_TRIGGER.DOUBLE_BRACE}
    />
  )
});
