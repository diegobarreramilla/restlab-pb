import { useState } from 'react';
import { IconPlus, IconTrash } from '@tabler/icons';
import ToggleSwitch from 'components/ToggleSwitch';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const BUILT_IN_HEADER_EXAMPLES = [
  'Authorization',
  'Proxy-Authorization',
  'Cookie',
  'Set-Cookie',
  'X-API-Key',
  'X-Auth-Token',
  'X-Access-Token',
  'X-CSRF-Token'
];

const normalize = (raw) => String(raw || '').trim();

/**
 * Compact editor for a case-insensitive name list. Used for both custom
 * header names and custom variable names — the shape is identical.
 */

const CHIP_MAX_LENGTH = 200;
const CHIP_MAX_COUNT = 200;

const ChipListEditor = ({ list, placeholder, onChange, addTestId, inputTestId, removeTestIdPrefix }) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const values = Array.isArray(list) ? list : [];
  const atCapacity = values.length >= CHIP_MAX_COUNT;

  const handleAdd = () => {
    const value = normalize(draft);
    if (!value || value.length > CHIP_MAX_LENGTH || atCapacity) return;
    if (values.some((v) => v.toLowerCase() === value.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...values, value]);
    setDraft('');
  };

  const handleRemove = (name) => {
    onChange(values.filter((v) => v !== name));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAdd();
    }
  };

  const trimmedDraft = normalize(draft);
  const draftTooLong = trimmedDraft.length > CHIP_MAX_LENGTH;
  const addDisabled = !trimmedDraft || draftTooLong || atCapacity;

  return (
    <>
      <div className="security-add-row flex items-center gap-2">
        <input
          type="text"
          className="security-input flex-1"
          placeholder={placeholder}
          value={draft}
          maxLength={CHIP_MAX_LENGTH}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={atCapacity}
          data-testid={inputTestId}
        />
        <button
          type="button"
          className="security-add-btn inline-flex items-center gap-1 text-[11px] font-medium"
          onClick={handleAdd}
          disabled={addDisabled}
          data-testid={addTestId}
        >
          <IconPlus size={13} strokeWidth={1.75} />
          {t('PREFERENCES.ADD')}
        </button>
      </div>

      {atCapacity && (
        <span className="security-sub text-[10.5px]">
          {t('PREFERENCES.REACHED_THE_ENTRY_LIMIT_REMOVE_ONE', { CHIP_MAX_COUNT })}
        </span>
      )}

      {values.length > 0 && (
        <ul className="security-chip-list flex flex-wrap gap-1.5">
          {values.map((name) => (
            <li key={name} className="security-chip inline-flex items-center gap-1 min-w-0 max-w-full">
              <span className="security-chip-text">{name}</span>
              <button
                type="button"
                className="security-chip-remove"
                onClick={() => handleRemove(name)}
                aria-label={t('PREFERENCES.REMOVE', { name })}
                data-testid={removeTestIdPrefix ? `${removeTestIdPrefix}-${name}` : undefined}
              >
                <IconTrash size={11} strokeWidth={1.75} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

const SecurityPane = ({
  aiEnabled,
  redactHeaders,
  redactBody,
  redactVariables,
  redactResponse,
  customRedactedHeaders,
  customRedactedVariables,
  reviewBeforeSend,
  onToggleReviewBeforeSend,
  onToggleRedactHeaders,
  onToggleRedactBody,
  onToggleRedactVariables,
  onToggleRedactResponse,
  onChangeCustomRedactedHeaders,
  onChangeCustomRedactedVariables
}) => {
  const { t } = useTranslation();
  if (!aiEnabled) {
    return (
      <div className="security-tab flex flex-col gap-3">
        <div className="ai-empty-notice px-3.5 py-3 text-xs">
          {t('PREFERENCES.TURN_ON_AI_IN_THE_CONFIGURATION_2')}
        </div>
      </div>
    );
  }

  return (
    <div className="security-tab flex flex-col gap-3">
      <div className="ai-empty-notice px-3.5 py-3 text-xs">
        {t('PREFERENCES.SENSITIVE_DATA_IS_AUTOMATICALLY_REDACTED_BEFORE')}
      </div>

      <div className="security-card">
        <div className="security-row flex items-center justify-between gap-3 px-3.5 py-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[12.5px] font-semibold">{t('PREFERENCES.REVIEW_BEFORE_SENDING')}</span>
            <span className="security-sub text-[11px]">
              {t('PREFERENCES.SHOWS_EXACTLY_WHAT_WILL_BE_SENT')}
            </span>
          </div>
          <ToggleSwitch
            size="xs"
            isOn={reviewBeforeSend}
            handleToggle={() => onToggleReviewBeforeSend(!reviewBeforeSend)}
            data-testid="ai-security-review-toggle"
          />
        </div>

        <div className="security-row flex items-center justify-between gap-3 px-3.5 py-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[12.5px] font-semibold">{t('PREFERENCES.REDACT_SENSITIVE_HEADER_VALUES')}</span>
            <span className="security-sub text-[11px]">
              {t('PREFERENCES.MASKS_AUTHORIZATION_COOKIES_API_KEYS_AND')}
            </span>
          </div>
          <ToggleSwitch
            size="xs"
            isOn={redactHeaders}
            handleToggle={() => onToggleRedactHeaders(!redactHeaders)}
            data-testid="ai-security-headers-toggle"
          />
        </div>

        <div className="security-row flex items-center justify-between gap-3 px-3.5 py-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[12.5px] font-semibold">{t('PREFERENCES.REDACT_SENSITIVE_BODY_KEYS')}</span>
            <span className="security-sub text-[11px]">
              <Trans i18nKey="PREFERENCES.MASKS_VALUES_UNDER_KEYS_LIKE_PASSWORD" components={{ c0: <code />, c1: <code />, c2: <code /> }} />
            </span>
          </div>
          <ToggleSwitch
            size="xs"
            isOn={redactBody}
            handleToggle={() => onToggleRedactBody(!redactBody)}
            data-testid="ai-security-body-toggle"
          />
        </div>

        <div className="security-row flex items-center justify-between gap-3 px-3.5 py-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[12.5px] font-semibold">{t('PREFERENCES.REDACT_RESPONSE_VALUES')}</span>
            <span className="security-sub text-[11px]">
              <Trans i18nKey="PREFERENCES.SENDS_THE_RESPONSE_AS_A_SHAPE" components={{ c0: <code>{'<string>'}</code>, c1: <code>{'<number>'}</code> }} />
            </span>
          </div>
          <ToggleSwitch
            size="xs"
            isOn={redactResponse}
            handleToggle={() => onToggleRedactResponse(!redactResponse)}
            data-testid="ai-security-response-toggle"
          />
        </div>

        <div className="security-row flex items-center justify-between gap-3 px-3.5 py-3">
          <div className="flex flex-col gap-0.5 min-w-0">
            <span className="text-[12.5px] font-semibold">{t('PREFERENCES.REDACT_SECRET_VARIABLE_VALUES')}</span>
            <span className="security-sub text-[11px]">
              <Trans i18nKey="PREFERENCES.MASKS_VALUES_WHOSE_NAMES_LOOK_LIKE" components={{ c0: <em /> }} />
            </span>
          </div>
          <ToggleSwitch
            size="xs"
            isOn={redactVariables}
            handleToggle={() => onToggleRedactVariables(!redactVariables)}
            data-testid="ai-security-variables-toggle"
          />
        </div>
      </div>

      <div className="security-card">
        <div className="security-row flex flex-col gap-2 px-3.5 py-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[12.5px] font-semibold">{t('PREFERENCES.CUSTOM_REDACTED_HEADERS')}</span>
            <span className="security-sub text-[11px]">
              {t('PREFERENCES.EXACT_CASE_INSENSITIVE_HEADER_NAMES_TO')}
            </span>
          </div>
          <ChipListEditor
            list={customRedactedHeaders}
            placeholder="X-Custom-Token"
            onChange={onChangeCustomRedactedHeaders}
            inputTestId="ai-security-custom-header-input"
            addTestId="ai-security-custom-header-add"
            removeTestIdPrefix="ai-security-custom-header-remove"
          />
        </div>

        <div className="security-row flex flex-col gap-2 px-3.5 py-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[12.5px] font-semibold">{t('PREFERENCES.CUSTOM_REDACTED_VARIABLES')}</span>
            <span className="security-sub text-[11px]">
              <Trans i18nKey="PREFERENCES.VARIABLE_NAMES_WHOSE_VALUES_SHOULD_ALWAYS" components={{ c0: <em /> }} />
            </span>
          </div>
          <ChipListEditor
            list={customRedactedVariables}
            placeholder="MY_SESSION_TOKEN"
            onChange={onChangeCustomRedactedVariables}
            inputTestId="ai-security-custom-var-input"
            addTestId="ai-security-custom-var-add"
            removeTestIdPrefix="ai-security-custom-var-remove"
          />
        </div>

        <div className="security-row flex flex-col gap-1 px-3.5 py-3">
          <span className="text-[11px] font-medium security-sub">{t('PREFERENCES.ALREADY_COVERED_BY_DEFAULT')}</span>
          <div className="security-builtin flex flex-wrap gap-1.5">
            {BUILT_IN_HEADER_EXAMPLES.map((name) => (
              <span key={name} className="security-builtin-chip">{name}</span>
            ))}
            <span className="security-builtin-more text-[10.5px]">
              <Trans i18nKey="PREFERENCES.PLUS_ANY_NAME_MATCHING_TOKEN_SECRET" components={{ c0: <code />, c1: <code />, c2: <code />, c3: <code /> }} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SecurityPane;
