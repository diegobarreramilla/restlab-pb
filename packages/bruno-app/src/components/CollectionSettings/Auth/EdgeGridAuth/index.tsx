import { IconAdjustmentsHorizontal, IconInfoCircle } from '@tabler/icons';
import get from 'lodash/get';
import React from 'react';
import { useDispatch } from 'react-redux';

import SensitiveFieldWarning from 'components/SensitiveFieldWarning';
import SingleLineEditor from 'components/SingleLineEditor';
import { updateCollectionAuth } from 'providers/ReduxStore/slices/collections';
import { saveCollectionSettings } from 'providers/ReduxStore/slices/collections/actions';
import { useTheme } from 'providers/Theme';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

interface AkamaiEdgeGridAuthValues {
  accessToken?: string;
  clientToken?: string;
  clientSecret?: string;
  baseURL?: string | null;
  nonce?: string | null;
  timestamp?: string | null;
  headersToSign?: string | null;
  maxBodySize?: number | null;
}

type EdgeGridField = keyof AkamaiEdgeGridAuthValues;

const toMaxBodySize = (value: string): number | null => {
  if (value === '' || value == null) return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
};

interface AkamaiEdgeGridAuthProps {
  collection: any;
}

const FIELDS: Array<{ key: EdgeGridField; labelKey: string; tooltipKey?: string; isSecret?: boolean }> = [
  { key: 'accessToken', labelKey: 'COLLECTION_SETTINGS.ACCESS_TOKEN', isSecret: true },
  { key: 'clientToken', labelKey: 'COLLECTION_SETTINGS.CLIENT_TOKEN', isSecret: true },
  { key: 'clientSecret', labelKey: 'COLLECTION_SETTINGS.CLIENT_SECRET', isSecret: true },
  { key: 'baseURL', labelKey: 'COMMON.BASE_URL', tooltipKey: 'COLLECTION_SETTINGS.DEFAULTS_TO_THE_REQUEST_URL_IF' },
  {
    key: 'nonce',
    labelKey: 'COLLECTION_SETTINGS.NONCE',
    tooltipKey: 'COLLECTION_SETTINGS.A_UNIQUE_NONCE_IS_REQUIRED_PER'
  },
  {
    key: 'timestamp',
    labelKey: 'COMMON.TIMESTAMP',
    tooltipKey: 'COLLECTION_SETTINGS.UTC_TIMESTAMP_OF_WHEN_THE_REQUEST'
  },
  {
    key: 'headersToSign',
    labelKey: 'COLLECTION_SETTINGS.HEADERS_TO_SIGN',
    tooltipKey: 'COLLECTION_SETTINGS.COMMA_SEPARATED_LIST_OF_HEADERS_TO'
  },
  {
    key: 'maxBodySize',
    labelKey: 'COLLECTION_SETTINGS.MAX_BODY_SIZE',
    tooltipKey: 'COLLECTION_SETTINGS.MAXIMUM_MESSAGE_BODY_SIZE_TO_INCLUDE'
  }
];

type EdgeGridFieldConfig = (typeof FIELDS)[number];

// Fields shown up front vs. those grouped under the "Advanced Settings" section
const BASIC_FIELDS = FIELDS.slice(0, 3);
const ADVANCED_FIELDS = FIELDS.slice(3);

const EdgeGridAuth: React.FC<AkamaiEdgeGridAuthProps> = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { storedTheme } = useTheme();

  const edgeGridAuth: AkamaiEdgeGridAuthValues =
    (collection.draft?.root
      ? get(collection, 'draft.root.request.auth.akamaiEdgegrid')
      : get(collection, 'root.request.auth.akamaiEdgegrid')) || {};

  const handleSave = () => dispatch(saveCollectionSettings(collection.uid));

  const handleFieldChange = (field: EdgeGridField, value: string) => {
    const content: AkamaiEdgeGridAuthValues = {
      accessToken: edgeGridAuth.accessToken || '',
      clientToken: edgeGridAuth.clientToken || '',
      clientSecret: edgeGridAuth.clientSecret || '',
      nonce: edgeGridAuth.nonce || '',
      timestamp: edgeGridAuth.timestamp || '',
      baseURL: edgeGridAuth.baseURL || '',
      headersToSign: edgeGridAuth.headersToSign || '',
      maxBodySize: edgeGridAuth.maxBodySize ?? null
    };

    if (field === 'maxBodySize') {
      content.maxBodySize = toMaxBodySize(value);
    } else {
      (content as Record<string, unknown>)[field] = value || '';
    }

    dispatch(
      updateCollectionAuth({
        mode: 'akamai-edgegrid',
        collectionUid: collection.uid,
        content
      })
    );
  };

  const renderField = ({ key, labelKey, tooltipKey, isSecret }: EdgeGridFieldConfig) => {
    const rawValue = edgeGridAuth[key];
    const fieldValue = rawValue === null || rawValue === undefined ? '' : String(rawValue);
    return (
      <div key={key}>
        <label>
          {t(labelKey)}
          {tooltipKey && (
            <span className="field-info">
              <IconInfoCircle size={16} />
              <span className="field-tooltip">{t(tooltipKey)}</span>
            </span>
          )}
        </label>
        <div className="single-line-editor-wrapper">
          <SingleLineEditor
            value={fieldValue}
            theme={storedTheme}
            onSave={handleSave}
            onChange={(val: string) => handleFieldChange(key, val)}
            collection={collection}
            isSecret={isSecret}
            isCompact
          />
          {isSecret && <SensitiveFieldWarning fieldName={`edgegrid-${key}`} secretName={key} value={rawValue} collection={collection} onReplaceValue={(val: string) => handleFieldChange(key, val)} />}
        </div>
      </div>
    );
  };

  return (
    <StyledWrapper className="mt-2 w-full">
      {BASIC_FIELDS.map(renderField)}

      <div className="advanced-settings-header">
        <span className="advanced-settings-icon">
          <IconAdjustmentsHorizontal size={16} />
        </span>
        <span>{t('COLLECTION_SETTINGS.ADVANCED_SETTINGS')}</span>
      </div>

      <>
        {ADVANCED_FIELDS.map(renderField)}
      </>

    </StyledWrapper>
  );
};

export default EdgeGridAuth;
