import React, { useState } from 'react';
import VariableScopeIcon from 'components/VariableScopeIcon';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

/**
 * Row for a scope with no active environment. `isEditing` and `isSubmitting` are owned by
 * VariableScopeList so only one row shows the name input, and the list can lock while it creates.
 */
const InlineEnvironmentCreator = ({
  scope,
  isEditing,
  isSubmitting,
  disabled,
  onStartEdit,
  onCloseEdit,
  onCreate,
  testIdPrefix
}) => {
  const { t } = useTranslation();
  const [environmentName, setEnvironmentName] = useState('');
  const [error, setError] = useState(null);

  const testId = (part) => `${testIdPrefix}-${part}-${scope.type}`;

  const startEditing = () => {
    setEnvironmentName('');
    setError(null);
    onStartEdit();
  };

  const createEnvironment = () => {
    if (isSubmitting) return;
    if (!environmentName.trim()) {
      setError(t('MESSAGES.ENVIRONMENT_NAME_REQUIRED'));
      return;
    }

    setError(null);
    onCreate(scope, environmentName)
      .then(onCloseEdit)
      .catch((createError) => setError(createError.message || t('MESSAGES.CREATE_ENVIRONMENT_FAILED')));
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      createEnvironment();
    } else if (event.key === 'Escape') {
      // Only leave the name input; the popover around the list should stay open.
      event.stopPropagation();
      onCloseEdit();
    }
  };

  return (
    <StyledWrapper>
      {isEditing ? (
        <div className="var-add-to-option scope-row is-editing">
          <input
            type="text"
            autoFocus
            disabled={isSubmitting}
            placeholder={t('ENVIRONMENTS.ENTER_ENVIRONMENT_NAME')}
            aria-label={t('ENVIRONMENTS.SCOPE_ENVIRONMENT_NAME', { context: scope.type.toUpperCase() })}
            className="create-env-input"
            value={environmentName}
            onChange={(event) => {
              setEnvironmentName(event.target.value);
              setError(null);
            }}
            onKeyDown={handleKeyDown}
            data-testid={testId('create-env-input')}
          />
          <button
            type="button"
            disabled={isSubmitting}
            className="create-env-submit"
            onClick={createEnvironment}
            data-testid={testId('create-env-submit')}
          >
            {isSubmitting ? t('ENVIRONMENTS.CREATING') : t('COMMON.CREATE')}
          </button>
        </div>
      ) : (
        <div className="var-add-to-option scope-row">
          <VariableScopeIcon scopeType={scope.type} muted />
          <span className="create-env-note" data-testid={testId('no-env')}>{t('ENVIRONMENTS.SCOPE_NO_ENVIRONMENT_SELECTED', { context: scope.type.toUpperCase() })}</span>
          <button
            type="button"
            className="var-add-to-link-button"
            disabled={disabled}
            onClick={startEditing}
            data-testid={testId('create-env-link')}
          >
            {t('ENVIRONMENTS.CREATE_ONE')}
          </button>
        </div>
      )}
      {isEditing && error ? (
        <div className="create-env-error" data-testid={testId('create-env-error')}>
          {error}
        </div>
      ) : null}
    </StyledWrapper>
  );
};

export default InlineEnvironmentCreator;
