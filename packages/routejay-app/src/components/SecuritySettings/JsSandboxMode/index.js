import { useEffect, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { IconShieldCheck, IconCode } from '@tabler/icons';
import Dropdown from 'components/Dropdown';
import { saveCollectionSecurityConfig } from 'providers/ReduxStore/slices/collections/actions';
import StyledWrapper from './StyledWrapper';
import ToolHint from 'components/ToolHint';
import { useTranslation } from 'react-i18next';

const SANDBOX_OPTIONS = [
  {
    key: 'safe',
    labelKey: 'COLLECTION_SETTINGS.SAFE_MODE',
    descriptionKey: 'COLLECTION_SETTINGS.JAVASCRIPT_CODE_IS_EXECUTED_IN_A',
    icon: IconShieldCheck,
    recommended: true
  },
  {
    key: 'developer',
    labelKey: 'COLLECTION_SETTINGS.DEVELOPER_MODE',
    descriptionKey: 'COLLECTION_SETTINGS.JAVASCRIPT_CODE_HAS_ACCESS_TO_THE',
    icon: IconCode,
    warningKey: 'MESSAGES.SANDBOX_WARNING',
    recommended: false
  }
];

const JsSandboxMode = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const dropdownRef = useRef(null);
  const [selectedMode, setSelectedMode] = useState(collection?.securityConfig?.jsSandboxMode || 'safe');

  useEffect(() => {
    setSelectedMode(collection?.securityConfig?.jsSandboxMode || 'safe');
  }, [collection?.securityConfig?.jsSandboxMode]);

  const onDropdownCreate = (instance) => {
    dropdownRef.current = instance;
  };

  const closeDropdown = () => {
    dropdownRef.current?.hide();
  };

  const handleKeyDown = (e) => {
    if (e && e.key === 'Escape') {
      closeDropdown();
    }
  };

  const handleModeChange = (mode) => {
    if (!collection?.uid || mode === selectedMode) {
      return;
    }

    dispatch(
      saveCollectionSecurityConfig(collection.uid, {
        jsSandboxMode: mode
      })
    )
      .then(() => {
        setSelectedMode(mode);
      })
      .catch((err) => {
        console.error(err);
        toast.error(t('COLLECTION_SETTINGS.FAILED_TO_UPDATE_SANDBOX_MODE'));
      });
  };

  const renderOption = (option) => {
    const OptionIcon = option.icon;
    const isActive = selectedMode === option.key;

    return (
      <button
        type="button"
        key={option.key}
        className={`sandbox-option ${option.key}-mode ${isActive ? 'active' : ''}`}
        onClick={() => handleModeChange(option.key)}
        role="menuitemradio"
        aria-checked={isActive}
        data-testid={`sandbox-mode-${option.key}`}
      >

        <div className="dropdown-label">
          <div className="sandbox-option-title">
            <div className="sandbox-option-radio">
              <input
                type="radio"
                name="sandbox-mode"
                value={option.key}
                checked={isActive}
              />
            </div>
            <OptionIcon size={24} strokeWidth={1.5} />
            {t(option.labelKey)}
            {option.recommended && <span className="recommended-badge">{t('COLLECTION_SETTINGS.RECOMMENDED')}</span>}
          </div>
          {option.warningKey && (<div><span className="developer-mode-warning">{t(option.warningKey)}</span></div>)}
          <div className="sandbox-option-description">{t(option.descriptionKey)}</div>
        </div>
      </button>
    );
  };

  const triggerIcon = (
    <div>
      <ToolHint text={`${selectedMode === 'developer' ? t('MESSAGES.DEVELOPER_MODE') : t('MESSAGES.SAFE_MODE')}`} toolhintId="JavascriptSandboxToolhintId" place="bottom">
        <div className={`sandbox-icon ${selectedMode === 'developer' ? 'developer-mode' : 'safe-mode'}`} data-testid="sandbox-mode-selector">
          {selectedMode === 'developer' ? <IconCode size={14} strokeWidth={2} /> : <IconShieldCheck size={14} strokeWidth={2} />}
        </div>
      </ToolHint>
    </div>
  );

  return (
    <StyledWrapper className="flex" onKeyDown={handleKeyDown}>
      <Dropdown onCreate={onDropdownCreate} icon={triggerIcon} placement="bottom-start">
        <div className="sandbox-dropdown">
          <div className="sandbox-header">{t('COLLECTION_SETTINGS.JAVASCRIPT_SANDBOX')}</div>
          {SANDBOX_OPTIONS.map(renderOption)}
        </div>
      </Dropdown>
    </StyledWrapper>
  );
};

export default JsSandboxMode;
