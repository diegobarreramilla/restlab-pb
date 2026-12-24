import i18n from 'src/i18n';
import React, { useRef, useState } from 'react';
import { useSelector, useStore } from 'react-redux';
import { IconX } from '@tabler/icons';
import ActionIcon from 'ui/ActionIcon';
import TextInput from 'ui/TextInput';
import MaskedInput from 'ui/MaskedInput';
import useOnClickOutside from 'hooks/useOnClickOutside';
import { variableNameRegex } from 'utils/common/regex';
import { invalidVariableNameError } from 'utils/common/variables';
import { VARIABLE_ADD_SCOPES } from 'utils/common/constants';
import { buildAddToScopes, createEnvironmentForScope } from 'utils/variables';
import VariableScopeList from 'components/VariableScopeList';
import StyledWrapper from './StyledWrapper';
import { findCollectionByUid } from 'utils/collections';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

/** Returns an error per field; empty object means valid. */
const validateSecretForm = ({ name, value }) => {
  const errors = {};
  if (!name) {
    errors.name = i18n.t('MESSAGES.NAME_EMPTY');
  } else if (!variableNameRegex.test(name)) {
    errors.name = invalidVariableNameError();
  }
  if (!value) {
    errors.value = i18n.t('MESSAGES.VALUE_EMPTY');
  }
  return errors;
};

const isEnvironmentTarget = (scope) => (
  scope.type === VARIABLE_ADD_SCOPES.GLOBAL || scope.type === VARIABLE_ADD_SCOPES.ENVIRONMENT
);

const SecretVariableForm = ({ collection, sourceLabel, defaultName, defaultValue, onSave, onClose }) => {
  const { t } = useTranslation();
  const [name, setName] = useState(defaultName);
  const [value, setValue] = useState(defaultValue);
  const [selectedTargetType, setSelectedTargetType] = useState(null);
  const [errors, setErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const formRef = useRef(null);
  const store = useStore();

  const freshCollection = useSelector((state) => findCollectionByUid(state.collections.collections, collection.uid));
  const globalEnvironments = useSelector((state) => state.globalEnvironments.globalEnvironments);
  const activeGlobalEnvironmentUid = useSelector((state) => state.globalEnvironments.activeGlobalEnvironmentUid);

  const targets = buildAddToScopes({
    state: {
      collections: { collections: [freshCollection] },
      globalEnvironments: { globalEnvironments, activeGlobalEnvironmentUid }
    },
    collection
  }).filter(isEnvironmentTarget);

  /** Saves on outside click or Enter. Without a selected environment it only closes. */
  const submit = () => {
    if (isSaving) return;
    if (!selectedTargetType) {
      onClose();
      return;
    }

    const trimmedName = name.trim();
    const validationErrors = validateSecretForm({ name: trimmedName, value });
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) return;

    setIsSaving(true);
    onSave({ name: trimmedName, value, targetType: selectedTargetType })
      .then(onClose)
      .catch((error) => {
        setErrors({ form: error.message });
        setIsSaving(false);
      });
  };

  useOnClickOutside(formRef, submit);

  const handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    }
  };

  /** Creates the environment from "Create One" and selects it as the target. */
  const createEnvironment = (scope, environmentName) => (
    createEnvironmentForScope({ scope, name: environmentName, collectionUid: collection.uid, store })
      .then(() => setSelectedTargetType(scope.type))
  );

  return (
    <StyledWrapper
      ref={formRef}
      role="dialog"
      aria-label={t('ENVIRONMENTS.SAVE_AS_A_SECRET_VARIABLE')}
      data-testid="secret-variable-form"
    >
      <div className="flex items-baseline justify-between gap-2">
        <div className="form-title">{t('ENVIRONMENTS.SAVE_AS_A_SECRET_VARIABLE')}</div>
        <div className="flex items-center gap-2">
          {sourceLabel && (
            <div className="source-badge" data-testid="secret-variable-source">
              <Trans i18nKey="ENVIRONMENTS.FROM" values={{ sourceLabel }} components={{ c0: <span className="source-badge-label" /> }} />
            </div>
          )}
          <ActionIcon
            size="xs"
            aria-label={t('COMMON.CLOSE')}
            data-testid="secret-variable-close"
            disabled={isSaving}
            onClick={(event) => {
              event.stopPropagation();
              onClose();
            }}
          >
            <IconX size={16} strokeWidth={1.5} />
          </ActionIcon>
        </div>
      </div>

      <TextInput
        id="secret-variable-name"
        label={t('COMMON.NAME')}
        value={name}
        error={errors.name}
        autoFocus={!sourceLabel}
        data-testid="secret-variable-name-input"
        onChange={(event) => setName(event.target.value)}
        onKeyDown={handleKeyDown}
      />

      <MaskedInput
        id="secret-variable-value"
        label={t('COMMON.VALUE')}
        value={value}
        error={errors.value}
        autoFocus={!!sourceLabel}
        data-testid="secret-variable-value-input"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
      />

      <div className="save-to-title">{t('ENVIRONMENTS.SAVE_TO')}</div>
      <div className="save-to-list">
        <VariableScopeList
          scopes={targets}
          selectedScopeType={selectedTargetType}
          onSelect={setSelectedTargetType}
          onCreateEnvironment={createEnvironment}
          testIdPrefix="secret-variable"
        />
      </div>
      {errors.form && <div className="form-error" data-testid="secret-variable-error">{errors.form}</div>}
    </StyledWrapper>
  );
};

export default SecretVariableForm;
