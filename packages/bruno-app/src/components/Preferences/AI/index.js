import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import get from 'lodash/get';
import debounce from 'lodash/debounce';
import { v4 as uuid } from 'uuid';
import { useFormik } from 'formik';
import { useDispatch, useSelector } from 'react-redux';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import { IconPlus, IconSettings, IconShieldLock, IconTerminal2 } from '@tabler/icons';
import IconSparkles from 'components/Icons/IconSparkles';
import StatusBadge from 'ui/StatusBadge';
import { savePreferences } from 'providers/ReduxStore/slices/app';
import ToggleSwitch from 'components/ToggleSwitch';
import { clearAiApiKey, getAiStatus } from 'utils/ai';
import ProviderCard from './ProviderCard';
import CompatEndpointCard from './CompatEndpointCard';
import AutocompletePane from './AutocompletePane';
import SecurityPane from './SecurityPane';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const OPENAI_COMPATIBLE_PREFIX = 'openai-compatible:';

// A local Ollama server answers on this machine and needs no API key.
const OLLAMA_ENDPOINT_PRESET = Object.freeze({
  name: 'Ollama (local)',
  baseURL: 'http://localhost:11434/v1'
});

const isCompatProviderId = (id) => typeof id === 'string' && id.startsWith(OPENAI_COMPATIBLE_PREFIX);

const aiPreferencesSchema = Yup.object().shape({
  enabled: Yup.boolean(),
  providers: Yup.object(),
  models: Yup.object(),
  defaultModel: Yup.string().max(200).nullable(),
  openaiCompatibleEndpoints: Yup.array().of(
    Yup.object().shape({
      id: Yup.string().required(),
      name: Yup.string().max(120).nullable(),
      baseURL: Yup.string().max(2048).nullable(),
      models: Yup.array().of(
        Yup.object().shape({
          id: Yup.string().required(),
          label: Yup.string().max(120).nullable(),
          modelId: Yup.string().max(200).nullable()
        })
      )
    })
  ),
  autocomplete: Yup.object().shape({
    enabled: Yup.boolean(),
    model: Yup.string().max(200).nullable(),
    triggerMode: Yup.string().oneOf(['aggressive', 'debounced', 'manual']).nullable()
  }),
  security: Yup.object().shape({
    redactHeaders: Yup.boolean(),
    redactBody: Yup.boolean(),
    redactVariables: Yup.boolean(),
    redactResponse: Yup.boolean(),
    customRedactedHeaders: Yup.array().of(Yup.string().max(200)).max(200),
    customRedactedVariables: Yup.array().of(Yup.string().max(200)).max(200),
    reviewBeforeSend: Yup.boolean()
  })
});

let lastActiveSubTab = 'config';

const AI = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const preferences = useSelector((state) => state.app.preferences);
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState(null);
  const [activeTab, setActiveTabState] = useState(lastActiveSubTab);
  const setActiveTab = useCallback((tab) => {
    lastActiveSubTab = tab;
    setActiveTabState(tab);
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await getAiStatus();
      setStatus(next);
      setStatusError(null);
    } catch (err) {
      setStatusError(err.message || t('MESSAGES.AI_STATUS_FAILED'));
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const providerIds = status ? Object.keys(status.providers) : [];

  const formik = useFormik({
    enableReinitialize: true,
    // Skip per-change validation — every toggle would otherwise re-run the
    // full nested schema (arrays of endpoints × models × …), which adds tens
    // of ms of blocking work per click. debouncedSave already validates via
    // `aiPreferencesSchema.validate` right before persisting.
    validateOnChange: false,
    validateOnBlur: false,
    initialValues: {
      enabled: get(preferences, 'ai.enabled', false),
      providers: providerIds.reduce((acc, id) => {
        acc[id] = { enabled: get(preferences, `ai.providers.${id}.enabled`, false) };
        return acc;
      }, {}),
      models: get(preferences, 'ai.models', {}),
      defaultModel: get(preferences, 'ai.defaultModel', ''),
      openaiCompatibleEndpoints: get(preferences, 'ai.openaiCompatibleEndpoints', []),
      autocomplete: {
        enabled: get(preferences, 'ai.autocomplete.enabled', false),
        model: get(preferences, 'ai.autocomplete.model', ''),
        triggerMode: get(preferences, 'ai.autocomplete.triggerMode', 'debounced')
      },
      security: {
        redactHeaders: get(preferences, 'ai.security.redactHeaders', true),
        redactBody: get(preferences, 'ai.security.redactBody', true),
        redactVariables: get(preferences, 'ai.security.redactVariables', true),
        redactResponse: get(preferences, 'ai.security.redactResponse', true),
        customRedactedHeaders: get(preferences, 'ai.security.customRedactedHeaders', []),
        customRedactedVariables: get(preferences, 'ai.security.customRedactedVariables', []),
        reviewBeforeSend: get(preferences, 'ai.security.reviewBeforeSend', false)
      }
    },
    validationSchema: aiPreferencesSchema,
    onSubmit: () => {}
  });

  const handleSave = useCallback(
    (values) =>
      dispatch(
        savePreferences({
          ...preferences,
          ai: {
            enabled: values.enabled,
            providers: values.providers,
            models: values.models,
            defaultModel: values.defaultModel || '',
            openaiCompatibleEndpoints: values.openaiCompatibleEndpoints || [],
            autocomplete: {
              enabled: values.autocomplete?.enabled === true,
              model: values.autocomplete?.model || '',
              triggerMode: values.autocomplete?.triggerMode || 'debounced'
            },
            security: {
              redactHeaders: values.security?.redactHeaders !== false,
              redactBody: values.security?.redactBody !== false,
              redactVariables: values.security?.redactVariables !== false,
              redactResponse: values.security?.redactResponse !== false,
              customRedactedHeaders: Array.isArray(values.security?.customRedactedHeaders)
                ? values.security.customRedactedHeaders
                : [],
              customRedactedVariables: Array.isArray(values.security?.customRedactedVariables)
                ? values.security.customRedactedVariables
                : [],
              reviewBeforeSend: values.security?.reviewBeforeSend === true
            }
          }
        })
      )
        .then(() => refreshStatus())
        .catch((err) => {
          console.error('Failed to save AI preferences:', err);
          toast.error(t('PREFERENCES.FAILED_TO_SAVE_AI_PREFERENCES'));
          throw err;
        }),
    [dispatch, preferences, refreshStatus, t]
  );

  const handleSaveRef = useRef(handleSave);
  handleSaveRef.current = handleSave;

  const debouncedSave = useCallback(
    debounce((values) => {
      aiPreferencesSchema
        .validate(values, { abortEarly: true })
        .then((validated) => handleSaveRef.current(validated))
        .catch(() => {});
    }, 400),
    []
  );

  useEffect(() => {
    if (formik.dirty && formik.isValid) {
      debouncedSave(formik.values);
    }
  }, [formik.values, formik.dirty, formik.isValid, debouncedSave]);

  useEffect(() => () => debouncedSave.flush(), [debouncedSave]);

  const saveSecurityImmediate = (patch) => {
    const nextSecurity = { ...formik.values.security, ...patch };
    const nextValues = { ...formik.values, security: nextSecurity };

    formik.setFieldValue('security', nextSecurity);
    debouncedSave.cancel();

    aiPreferencesSchema
      .validate(nextValues, { abortEarly: true })
      .then((validated) => handleSaveRef.current(validated))
      .catch(() => {});
  };
  const modelsByProvider = useMemo(() => {
    const grouped = {};
    (status?.models || []).forEach((model) => {
      if (!grouped[model.provider]) grouped[model.provider] = [];
      grouped[model.provider].push(model);
    });
    return grouped;
  }, [status]);

  const isModelEnabled = (modelId) => get(formik.values, `models.${modelId}.enabled`, true);

  const handleToggleModel = (modelId, next) => {
    formik.setFieldValue(`models.${modelId}.enabled`, next);
  };

  const endpoints = formik.values.openaiCompatibleEndpoints || [];

  const handleAddEndpoint = async (preset = null) => {
    const newEndpoint = {
      id: uuid(),
      name: preset?.name || `Endpoint ${endpoints.length + 1}`,
      baseURL: preset?.baseURL || '',
      models: []
    };
    const next = [...endpoints, newEndpoint];
    formik.setFieldValue('openaiCompatibleEndpoints', next);
    formik.setFieldValue(`providers.${OPENAI_COMPATIBLE_PREFIX}${newEndpoint.id}.enabled`, true);
    // Persist immediately so the backend recognises the new virtual provider id
    // by the time the user enters an API key. The card derives a `pending` flag
    // from `status.providers` so its key/test actions stay disabled until this
    // resolves, which also closes the race with debouncedSave.
    try {
      await handleSaveRef.current({
        ...formik.values,
        openaiCompatibleEndpoints: next,
        providers: {
          ...formik.values.providers,
          [`${OPENAI_COMPATIBLE_PREFIX}${newEndpoint.id}`]: { enabled: true }
        }
      });
    } catch (_) {
      // toast already raised by handleSave
    }
  };

  const updateEndpoint = (endpointId, patch) => {
    const next = endpoints.map((e) => (e.id === endpointId ? { ...e, ...patch } : e));
    formik.setFieldValue('openaiCompatibleEndpoints', next);
  };

  const updateEndpointModels = (endpointId, mapFn) => {
    const next = endpoints.map((e) => (e.id === endpointId ? { ...e, models: mapFn(e.models || []) } : e));
    formik.setFieldValue('openaiCompatibleEndpoints', next);
  };

  const handleRemoveEndpoint = async (endpointId) => {
    const providerId = `${OPENAI_COMPATIBLE_PREFIX}${endpointId}`;
    const removed = endpoints.find((e) => e.id === endpointId);
    const removedModelIds = new Set((removed?.models || []).map((m) => m.id));

    const next = endpoints.filter((e) => e.id !== endpointId);
    formik.setFieldValue('openaiCompatibleEndpoints', next);

    const providersCopy = { ...formik.values.providers };
    delete providersCopy[providerId];
    formik.setFieldValue('providers', providersCopy);

    // Drop per-model toggles and clear any selector still pointing at a removed
    // model so the picker doesn't resolve to an unknown id later.
    if (removedModelIds.size > 0) {
      const modelsCopy = { ...(formik.values.models || {}) };
      for (const id of removedModelIds) delete modelsCopy[id];
      formik.setFieldValue('models', modelsCopy);

      if (removedModelIds.has(formik.values.defaultModel)) {
        formik.setFieldValue('defaultModel', '');
      }
      if (removedModelIds.has(formik.values.autocomplete?.model)) {
        formik.setFieldValue('autocomplete.model', '');
      }
    }

    // Best-effort key cleanup so we don't leave orphan encrypted blobs on disk.
    try {
      await clearAiApiKey({ providerId });
    } catch (_) {
      // ignore, key may not have been set
    }
  };

  const usableModels = useMemo(() => {
    if (!status) return [];
    const endpointsById = new Map((formik.values.openaiCompatibleEndpoints || []).map((e) => [e.id, e]));
    return (status.models || []).filter((m) => {
      if (!formik.values.providers?.[m.provider]?.enabled) return false;
      if (!status.providers?.[m.provider]?.configured) return false;
      if (!isModelEnabled(m.id)) return false;
      if (isCompatProviderId(m.provider)) {
        const endpointId = m.provider.slice(OPENAI_COMPATIBLE_PREFIX.length);
        const endpoint = endpointsById.get(endpointId);
        if (!endpoint?.baseURL) return false;
      }
      return true;
    });
  }, [status, formik.values.providers, formik.values.models, formik.values.openaiCompatibleEndpoints]);

  return (
    <StyledWrapper className="w-full flex flex-col text-xs self-stretch min-h-0">
      <div className="flex items-center gap-2">
        <div className="section-header">{t('PREFERENCES.AI')}</div>
        <StatusBadge status="info" size="xs">
          {t('COMMON.BETA')}
        </StatusBadge>
      </div>

      <div className="ai-tabs flex items-center" role="tablist" aria-label={t('PREFERENCES.AI_PREFERENCES')}>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'config'}
          className={`ai-tab ${activeTab === 'config' ? 'active' : ''}`}
          onClick={() => setActiveTab('config')}
          data-testid="ai-tab-config"
        >
          <IconSettings size={14} strokeWidth={1.5} />
          {t('PREFERENCES.CONFIGURATION')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'autocomplete'}
          className={`ai-tab ${activeTab === 'autocomplete' ? 'active' : ''}`}
          onClick={() => setActiveTab('autocomplete')}
          data-testid="ai-tab-autocomplete"
        >
          <IconTerminal2 size={14} strokeWidth={1.5} />
          {t('PREFERENCES.AUTOCOMPLETE')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'security'}
          className={`ai-tab ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => setActiveTab('security')}
          data-testid="ai-tab-security"
        >
          <IconShieldLock size={14} strokeWidth={1.5} />
          {t('PREFERENCES.SECURITY')}
        </button>
      </div>

      {statusError && (
        <div className="ai-empty-notice px-3.5 py-3 text-xs" role="alert">
          {statusError}
        </div>
      )}

      {activeTab === 'config' && (
        <div className="ai-tab-panel" role="tabpanel">
          <div className="ai-master flex items-center justify-between gap-4 px-3.5 py-3 mb-4">
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center gap-2 text-[13px] font-semibold">
                <IconSparkles size={15} strokeWidth={1.75} className="ai-master-icon" />
                <span className="text-[13px] font-semibold">{t('PREFERENCES.AI_FEATURES')}</span>
                <span className="ai-master-summary text-[11px]">
                  {t('PREFERENCES.TURN_ON_TO_CONFIGURE_PROVIDERS_AND')}
                </span>
              </div>
            </div>
            <ToggleSwitch
              size="xs"
              isOn={formik.values.enabled}
              handleToggle={() => formik.setFieldValue('enabled', !formik.values.enabled)}
            />
          </div>

          {!formik.values.enabled && !statusError && (
            <div className="ai-empty-notice px-3.5 py-3 text-xs">
              {t('PREFERENCES.BRING_YOUR_OWN_API_KEY_RESTLAB')}
            </div>
          )}

          {formik.values.enabled && status && (
            <>
              <div className="ai-section-header text-[11px] font-medium uppercase tracking-wider mb-2">
                {t('PREFERENCES.PROVIDERS')}
              </div>
              <div className="flex flex-col gap-1.5">
                {providerIds
                  .filter((id) => !isCompatProviderId(id))
                  .map((id) => {
                    const provider = status.providers[id];
                    const providerEnabled = get(formik.values, `providers.${id}.enabled`, false);

                    const providerToggle = (
                      <ToggleSwitch
                        size="xs"
                        isOn={providerEnabled}
                        handleToggle={() =>
                          formik.setFieldValue(`providers.${id}.enabled`, !providerEnabled)}
                      />
                    );

                    return (
                      <ProviderCard
                        key={id}
                        provider={provider}
                        providerEnabled={providerEnabled}
                        providerToggle={providerToggle}
                        models={modelsByProvider[id] || []}
                        isModelEnabled={isModelEnabled}
                        onToggleModel={handleToggleModel}
                        onStatusChange={(next) => setStatus(next)}
                      />
                    );
                  })}
              </div>

              <div className="ai-section-header flex items-center justify-between text-[11px] font-medium uppercase tracking-wider mt-5 mb-2">
                <span>{t('PREFERENCES.OPENAI_COMPATIBLE_ENDPOINTS')}</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className="compat-add-btn inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer normal-case tracking-normal"
                    onClick={() => handleAddEndpoint(OLLAMA_ENDPOINT_PRESET)}
                    data-testid="ai-compat-add-ollama"
                  >
                    <IconPlus size={13} strokeWidth={1.75} />
                    {t('PREFERENCES.USE_LOCAL_OLLAMA')}
                  </button>
                  <button
                    type="button"
                    className="compat-add-btn inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer normal-case tracking-normal"
                    onClick={() => handleAddEndpoint()}
                    data-testid="ai-compat-add-endpoint"
                  >
                    <IconPlus size={13} strokeWidth={1.75} />
                    {t('PREFERENCES.ADD_ENDPOINT')}
                  </button>
                </div>
              </div>

              {endpoints.length === 0 && (
                <div className="ai-empty-notice px-3.5 py-3 text-xs">
                  {t('PREFERENCES.RUN_A_MODEL_ON_YOUR_OWN')}
                </div>
              )}

              {endpoints.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  {endpoints.map((endpoint) => {
                    const providerId = `${OPENAI_COMPATIBLE_PREFIX}${endpoint.id}`;
                    const pending = !status.providers[providerId];
                    const provider = status.providers[providerId] || {
                      id: providerId,
                      label: endpoint.name,
                      configured: false,
                      isCustom: true
                    };
                    const providerEnabled = get(formik.values, `providers.${providerId}.enabled`, false);

                    const providerToggle = (
                      <ToggleSwitch
                        size="xs"
                        isOn={providerEnabled}
                        handleToggle={() =>
                          formik.setFieldValue(`providers.${providerId}.enabled`, !providerEnabled)}
                      />
                    );

                    return (
                      <CompatEndpointCard
                        key={endpoint.id}
                        endpoint={endpoint}
                        provider={provider}
                        providerEnabled={providerEnabled}
                        providerToggle={providerToggle}
                        pending={pending}
                        isModelEnabled={isModelEnabled}
                        onToggleModel={handleToggleModel}
                        onChangeName={(name) => updateEndpoint(endpoint.id, { name })}
                        onChangeBaseURL={(baseURL) => updateEndpoint(endpoint.id, { baseURL })}
                        onAddModel={(model) =>
                          updateEndpointModels(endpoint.id, (models) => [...models, model])}
                        onRemoveModel={(modelId) =>
                          updateEndpointModels(endpoint.id, (models) =>
                            models.filter((m) => m.id !== modelId)
                          )}
                        onUpdateModel={(modelId, patch) =>
                          updateEndpointModels(endpoint.id, (models) =>
                            models.map((m) => (m.id === modelId ? { ...m, ...patch } : m))
                          )}
                        onRemoveEndpoint={handleRemoveEndpoint}
                        onStatusChange={(next) => setStatus(next)}
                      />
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'autocomplete' && (
        <div className="ai-tab-panel" role="tabpanel">
          <AutocompletePane
            aiEnabled={formik.values.enabled}
            enabled={formik.values.autocomplete?.enabled === true}
            model={formik.values.autocomplete?.model || ''}
            triggerMode={formik.values.autocomplete?.triggerMode || 'debounced'}
            availableModels={usableModels}
            hasConfiguredProvider={Boolean(
              status && Object.entries(status.providers || {}).some(
                ([providerId, p]) => p?.configured && formik.values.providers?.[providerId]?.enabled
              )
            )}
            onToggleEnabled={(next) => formik.setFieldValue('autocomplete.enabled', next)}
            onChangeModel={(next) => formik.setFieldValue('autocomplete.model', next)}
            onChangeTriggerMode={(next) => formik.setFieldValue('autocomplete.triggerMode', next)}
          />
        </div>
      )}

      {activeTab === 'security' && (
        <div className="ai-tab-panel" role="tabpanel">
          <SecurityPane
            aiEnabled={formik.values.enabled}
            redactHeaders={formik.values.security?.redactHeaders !== false}
            redactBody={formik.values.security?.redactBody !== false}
            redactVariables={formik.values.security?.redactVariables !== false}
            redactResponse={formik.values.security?.redactResponse !== false}
            customRedactedHeaders={formik.values.security?.customRedactedHeaders || []}
            customRedactedVariables={formik.values.security?.customRedactedVariables || []}
            reviewBeforeSend={formik.values.security?.reviewBeforeSend === true}
            onToggleReviewBeforeSend={(next) => saveSecurityImmediate({ reviewBeforeSend: next })}
            onToggleRedactHeaders={(next) => saveSecurityImmediate({ redactHeaders: next })}
            onToggleRedactBody={(next) => saveSecurityImmediate({ redactBody: next })}
            onToggleRedactVariables={(next) => saveSecurityImmediate({ redactVariables: next })}
            onToggleRedactResponse={(next) => saveSecurityImmediate({ redactResponse: next })}
            onChangeCustomRedactedHeaders={(next) => saveSecurityImmediate({ customRedactedHeaders: next })}
            onChangeCustomRedactedVariables={(next) => saveSecurityImmediate({ customRedactedVariables: next })}
          />
        </div>
      )}
    </StyledWrapper>
  );
};

export default AI;
