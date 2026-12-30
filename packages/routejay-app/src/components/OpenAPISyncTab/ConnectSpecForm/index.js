import { useState } from 'react';
import { IconCheck } from '@tabler/icons';
import Button from 'ui/Button';
import OpenAPISyncIcon from 'components/Icons/OpenAPISync';
import useWorkspaceApiSpecs from 'hooks/useWorkspaceApiSpecs';
import SpecSourcePicker from 'components/OpenAPISyncTab/SpecSourcePicker';
import { isSpecSourceReady } from 'components/OpenAPISyncTab/SpecSourcePicker/utils';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const FEATURE_KEYS = ['MESSAGES.FEATURE_DETECT', 'MESSAGES.FEATURE_TRACK', 'MESSAGES.FEATURE_SYNC', 'MESSAGES.FEATURE_PRESERVED'];

const SOURCE_HINT_KEYS = {
  workspace: 'MESSAGES.SOURCE_HINT_WORKSPACE',
  url: 'MESSAGES.SOURCE_HINT_URL',
  file: 'MESSAGES.SOURCE_HINT_FILE'
};

const ConnectSpecForm = ({ sourceUrl, setSourceUrl, isLoading, error, setError, onConnect }) => {
  const { t } = useTranslation();
  const [mode, setMode] = useState('workspace');
  const workspaceSpecs = useWorkspaceApiSpecs();

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setSourceUrl('');
    setError(null);
  };

  const handleSourceError = (message) => {
    setError(message);
    if (message) setSourceUrl('');
  };

  return (
    <StyledWrapper>
      <div className="setup-header">
        <OpenAPISyncIcon size={56} className="setup-icon" data-testid="openapi-connect-icon" />
        <h2 className="setup-title">{t('OPENAPI_SYNC.CONNECT_TO_OPENAPI_SPEC')}</h2>
        <p className="setup-description">
          {t('OPENAPI_SYNC.KEEP_YOUR_COLLECTION_SYNCHRONIZED_WITH_AN')}
        </p>
      </div>

      <form
        className="setup-form"
        onSubmit={(e) => {
          e.preventDefault(); onConnect();
        }}
      >
        <SpecSourcePicker
          mode={mode}
          onModeChange={handleModeChange}
          value={sourceUrl}
          onChange={setSourceUrl}
          onError={handleSourceError}
          action={(
            <Button
              type="submit"
              data-testid="openapi-connect-button"
              size="sm"
              className="connect-button"
              disabled={!isSpecSourceReady(mode, sourceUrl, workspaceSpecs)}
              loading={isLoading}
            >
              {t('OPENAPI_SYNC.CONNECT')}
            </Button>
          )}
        />
        <p className="setup-hint">{t(SOURCE_HINT_KEYS[mode])}</p>
        {error && (
          <p className="setup-error" role="alert" data-testid="openapi-connect-error">{error}</p>
        )}
      </form>

      <div className="setup-features">
        {FEATURE_KEYS.map((key) => t(key)).map((text) => (
          <div className="setup-feature" key={text}>
            <IconCheck size={16} />
            <span>{text}</span>
          </div>
        ))}
      </div>
    </StyledWrapper>
  );
};

export default ConnectSpecForm;
