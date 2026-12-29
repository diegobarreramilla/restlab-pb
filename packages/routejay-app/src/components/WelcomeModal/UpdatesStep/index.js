import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

const UpdatesStep = ({ automaticUpdates, onChange }) => {
  const { t } = useTranslation();
  return (
    <StyledWrapper className="step-body">
      <div className="step-label">{t('WELCOME.UPDATES')}</div>
      <div className="step-title">{t('WELCOME.KEEP_ROUTEJAY_UP_TO_DATE')}</div>
      <label className="updates-choice" htmlFor="welcome-automatic-updates">
        <input
          id="welcome-automatic-updates"
          type="checkbox"
          checked={automaticUpdates}
          onChange={(e) => onChange(e.target.checked)}
          data-testid="welcome-automatic-updates"
        />
        <span>{t('WELCOME.INSTALL_UPDATES_AUTOMATICALLY')}</span>
      </label>
      <div className="step-description">{t('WELCOME.AUTOMATIC_UPDATES_DESC')}</div>
      <div className="step-description">{t('WELCOME.SECURITY_UPDATES_ALWAYS')}</div>
    </StyledWrapper>
  );
};

export default UpdatesStep;
