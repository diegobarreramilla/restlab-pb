import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { IconArrowsExchange, IconX } from '@tabler/icons';
import { savePreferences } from 'providers/ReduxStore/slices/app';
import Button from 'ui/Button';
import StyledWrapper from './StyledWrapper';

/** Sets aside the "coming from another client" card for good, after an import or when the user closes it. */
export const dismissComingFromCard = () => (dispatch, getState) => {
  const preferences = getState().app.preferences;
  if (preferences?.onboarding?.importCardDismissed) return Promise.resolve();
  return dispatch(savePreferences({ ...preferences, onboarding: { ...preferences.onboarding, importCardDismissed: true } }));
};

// The way in for people leaving another API client: import from there, with a report of anything that did not carry over.
const ComingFromCard = ({ onImport }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const dismissed = useSelector((state) => state.app.preferences?.onboarding?.importCardDismissed === true);

  if (dismissed) return null;

  return (
    <StyledWrapper data-testid="coming-from-card">
      <div className="coming-from-icon">
        <IconArrowsExchange size={20} stroke={1.5} />
      </div>
      <div className="coming-from-copy">
        <div className="coming-from-title">{t('WORKSPACE_HOME.COMING_FROM_TITLE')}</div>
        <div className="coming-from-desc">{t('WORKSPACE_HOME.COMING_FROM_DESCRIPTION')}</div>
      </div>
      <Button color="secondary" size="sm" onClick={onImport} data-testid="coming-from-import">
        {t('WORKSPACE_HOME.COMING_FROM_IMPORT')}
      </Button>
      <button
        type="button"
        className="coming-from-close"
        onClick={() => dispatch(dismissComingFromCard()).catch(() => {})}
        aria-label={t('WORKSPACE_HOME.COMING_FROM_DISMISS')}
        title={t('WORKSPACE_HOME.COMING_FROM_DISMISS')}
        data-testid="coming-from-dismiss"
      >
        <IconX size={14} stroke={1.5} />
      </button>
    </StyledWrapper>
  );
};

export default ComingFromCard;
