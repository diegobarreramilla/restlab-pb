import { IconAdjustmentsHorizontal, IconInfoCircle } from '@tabler/icons';
import get from 'lodash/get';
import React from 'react';
import { useDispatch } from 'react-redux';

import SensitiveFieldWarning from 'components/SensitiveFieldWarning';
import SingleLineEditor from 'components/SingleLineEditor';
import { sendRequest } from 'providers/ReduxStore/slices/collections/actions';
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

// Coerce the Max Body Size editor string into the numeric value the model stores (empty/invalid -> null).
const toMaxBodySize = (value: string): number | null => {
  if (value === '' || value == null) return null;
  const num = Number(value);
  return Number.isNaN(num) ? null : num;
};

interface AkamaiEdgeGridAuthProps {
  item: any;
  collection: any;
  request: any;
  updateAuth: (payload: any) => any;
  save: () => void;
  readOnly?: boolean;
}

const FIELDS: Array<{ key: EdgeGridField; labelKey: string; tooltipKey?: string; isSecret?: boolean }> = [
  { key: 'accessToken', labelKey: 'REQUEST_PANE.ACCESS_TOKEN', isSecret: true },
  { key: 'clientToken', labelKey: 'REQUEST_PANE.CLIENT_TOKEN', isSecret: true },
  { key: 'clientSecret', labelKey: 'REQUEST_PANE.CLIENT_SECRET', isSecret: true },
  { key: 'baseURL', labelKey: 'COMMON.BASE_URL', tooltipKey: 'REQUEST_PANE.DEFAULTS_TO_THE_REQUEST_URL_IF' },
  {
    key: 'nonce',
    labelKey: 'REQUEST_PANE.NONCE',
    tooltipKey: 'REQUEST_PANE.A_UNIQUE_NONCE_IS_REQUIRED_PER'
  },
  {
    key: 'timestamp',
    labelKey: 'COMMON.TIMESTAMP',
    tooltipKey: 'REQUEST_PANE.UTC_TIMESTAMP_OF_WHEN_THE_REQUEST'
  },
  {
    key: 'headersToSign',
    labelKey: 'REQUEST_PANE.HEADERS_TO_SIGN',
    tooltipKey: 'REQUEST_PANE.COMMA_SEPARATED_LIST_OF_HEADERS_TO'
  },
  {
    key: 'maxBodySize',
    labelKey: 'REQUEST_PANE.MAX_BODY_SIZE',
    tooltipKey: 'REQUEST_PANE.MAXIMUM_MESSAGE_BODY_SIZE_TO_INCLUDE'
  }
];

type EdgeGridFieldConfig = (typeof FIELDS)[number];

// Fields shown up front vs. those grouped under the "Advanced Settings" section
const BASIC_FIELDS = FIELDS.slice(0, 3);
const ADVANCED_FIELDS = FIELDS.slice(3);

const EdgeGridAuth: React.FC<AkamaiEdgeGridAuthProps> = ({ item, collection, updateAuth, request, save, readOnly }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const { storedTheme } = useTheme();

  const edgeGridAuth: AkamaiEdgeGridAuthValues = get(request, 'auth.akamaiEdgegrid') || {};
  const requestUrl = get(request, 'url', '');

  const handleRun = () => dispatch(sendRequest(item, collection.uid));

  const handleSave = () => {
    save();
  };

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
      updateAuth({
        mode: 'akamai-edgegrid',
        collectionUid: collection.uid,
        itemUid: item.uid,
        content
      })
    );
  };

  const renderField = ({ key, labelKey, tooltipKey, isSecret }: EdgeGridFieldConfig) => {
    const label = t(labelKey);
    const tooltip = tooltipKey && t(tooltipKey);
    const rawValue = key === 'baseURL' ? edgeGridAuth.baseURL || requestUrl : edgeGridAuth[key];
    const fieldValue = rawValue === null || rawValue === undefined ? '' : String(rawValue);
    return (
      <div key={key}>
        <label>
          {label}
          {tooltip && (
            <span className="field-info">
              <IconInfoCircle size={16} />
              <span className="field-tooltip">{tooltip}</span>
            </span>
          )}
        </label>
        <div className="single-line-editor-wrapper">
          <SingleLineEditor
            value={fieldValue}
            theme={storedTheme}
            onSave={handleSave}
            onChange={(val: string) => handleFieldChange(key, val)}
            onRun={handleRun}
            collection={collection}
            item={item}
            isSecret={isSecret}
            readOnly={readOnly}
            isCompact
          />
          {isSecret && <SensitiveFieldWarning fieldName={`edgegrid-${key}`} secretName={key} value={rawValue} collection={collection} item={item} fieldKey={key} onReplaceValue={(val: string) => handleFieldChange(key, val)} />}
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
        <span>{t('REQUEST_PANE.ADVANCED_SETTINGS')}</span>
      </div>

        <>
          {ADVANCED_FIELDS.map(renderField)}
        </>

    </StyledWrapper>
  );
};

export default EdgeGridAuth;
