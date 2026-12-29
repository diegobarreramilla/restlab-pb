import React from 'react';
import { useDispatch } from 'react-redux';
import StyledWrapper from './StyledWrapper';
import { updateCollectionPresets } from 'providers/ReduxStore/slices/collections';
import { saveCollectionSettings } from 'providers/ReduxStore/slices/collections/actions';
import { get } from 'lodash';
import Button from 'ui/Button';
import MenuDropdown from 'ui/MenuDropdown';
import SegmentedControl from 'ui/SegmentedControl';
import { IconCaretDown } from '@tabler/icons';
import { DEFAULT_PRESET_REQUEST_TYPE } from 'utils/common/constants';
import { requestTypeItems } from './constants';
import { useTranslation } from 'react-i18next';

const PresetsSettings = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const initialPresets = { requestType: DEFAULT_PRESET_REQUEST_TYPE, requestUrl: '' };

  // Get presets from draft.routejayConfig if it exists, otherwise from routejayConfig
  const currentPresets = collection.draft?.routejayConfig
    ? get(collection, 'draft.routejayConfig.presets', initialPresets)
    : get(collection, 'routejayConfig.presets', initialPresets);

  // Helper to update presets config
  const updatePresets = (updates) => {
    const updatedPresets = { ...currentPresets, ...updates };
    dispatch(updateCollectionPresets({
      collectionUid: collection.uid,
      presets: updatedPresets
    }));
  };

  // Default environment is part of the collection presets; like Request Type and Base URL
  // it is written to the draft and persisted via the Save button (or autosave).
  const environments = collection?.environments || [];
  const defaultEnvironmentName = currentPresets.defaultEnvironment || '';

  const handleDefaultEnvironmentChange = (name) => {
    if (name) {
      updatePresets({ defaultEnvironment: name });
    } else {
      // "None" — remove the default from the draft presets.
      const { defaultEnvironment, ...rest } = currentPresets;
      dispatch(updateCollectionPresets({ collectionUid: collection.uid, presets: rest }));
    }
  };

  const defaultEnvironmentItems = [
    { id: '', label: t('COLLECTION_SETTINGS.NONE'), onClick: () => handleDefaultEnvironmentChange('') },
    ...environments.map((env) => ({
      id: env.name,
      label: env.name,
      onClick: () => handleDefaultEnvironmentChange(env.name)
    }))
  ];

  const handleSave = () => dispatch(saveCollectionSettings(collection.uid));

  const handleRequestTypeChange = (value) => {
    updatePresets({ requestType: value });
  };

  const handleRequestUrlChange = (e) => {
    updatePresets({ requestUrl: e.target.value });
  };

  const requestType = currentPresets.requestType || DEFAULT_PRESET_REQUEST_TYPE;

  return (
    <StyledWrapper className="h-full w-full">
      <div className="routejay-form">
        <div className="preset-field">
          <label className="preset-field-label">{t('COLLECTION_SETTINGS.DEFAULT_REQUEST_TYPE')}</label>
          <p className="preset-field-subtitle">{t('COLLECTION_SETTINGS.SELECTED_BY_DEFAULT_FOR_NEW_REQUESTS')}</p>
          <SegmentedControl
            ariaLabel={t('COLLECTION_SETTINGS.DEFAULT_REQUEST_TYPE')}
            name="requestType"
            value={requestType}
            onChange={handleRequestTypeChange}
            items={requestTypeItems}
            size="sm"
          />
        </div>

        <div className="preset-field">
          <label className="preset-field-label" htmlFor="request-url">{t('COLLECTION_SETTINGS.DEFAULT_BASE_URL')}</label>
          <p className="preset-field-subtitle">{t('COLLECTION_SETTINGS.PRE_FILLS_THE_URL_FIELD_FOR')}</p>
          <input
            id="request-url"
            data-testid="presets-request-url"
            type="text"
            name="requestUrl"
            placeholder={t('COLLECTION_SETTINGS.REQUEST_URL')}
            className="block textbox preset-input mousetrap"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck="false"
            onChange={handleRequestUrlChange}
            value={currentPresets.requestUrl || ''}
          />
        </div>

        <div className="preset-field">
          <label className="preset-field-label" htmlFor="default-environment">{t('COLLECTION_SETTINGS.DEFAULT_ENVIRONMENT')}</label>
          <p className="preset-field-subtitle">{t('COLLECTION_SETTINGS.SELECTED_WHEN_THIS_COLLECTION_IS_SHARED')}</p>
          <div className="default-env-dropdown">
            <MenuDropdown
              items={defaultEnvironmentItems}
              selectedItemId={defaultEnvironmentName}
              data-testid="presets-default-environment"
              placement="bottom-start"
              sameWidth
            >
              <button
                type="button"
                id="default-environment"
                className="default-env-trigger flex items-center justify-between cursor-pointer"
              >
                <span className="truncate">{defaultEnvironmentName || t('COLLECTION_SETTINGS.NONE')}</span>
                <IconCaretDown className="caret" size={14} strokeWidth={2} />
              </button>
            </MenuDropdown>
          </div>
        </div>

        <div className="mt-6">
          <Button type="button" size="sm" data-testid="presets-save-btn" onClick={handleSave}>
            {t('COMMON.SAVE')}
          </Button>
        </div>
      </div>
    </StyledWrapper>
  );
};

export default PresetsSettings;
