import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from 'ui/Button';
import Markdown from 'components/MarkDown';
import { humanizeDate } from 'utils/common';
import { callIpc } from 'utils/common/ipc';
import { version as installedVersion } from '../../../../package.json';
import { updateCheckFailureMessage } from './updateErrors';
import StyledWrapper from './StyledWrapper';

// RestLab looks for a newer version only when the user asks, here or from Help › Check for Updates…
const Updates = () => {
  const { t } = useTranslation();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const check = () => {
    setChecking(true);
    setError(null);
    callIpc('renderer:updates:check')
      .then(setResult)
      .catch((err) => {
        setResult(null);
        setError(updateCheckFailureMessage(t, err));
      })
      .finally(() => setChecking(false));
  };

  const latest = result?.releases[0];

  return (
    <StyledWrapper className="w-full" data-testid="updates">
      <div className="updates-section-title">{t('UPDATES.TITLE')}</div>
      <p className="updates-description">{t('UPDATES.INSTALLED_VERSION', { version: result?.currentVersion ?? installedVersion })}</p>
      <p className="updates-description">{t('UPDATES.ONLY_WHEN_ASKED')}</p>

      <div className="updates-status flex items-center gap-3">
        <Button size="sm" onClick={check} loading={checking} data-testid="updates-check">
          {t('UPDATES.CHECK')}
        </Button>
        {result && !latest && <span data-testid="updates-up-to-date">{t('UPDATES.UP_TO_DATE')}</span>}
        {result && latest && (
          <Button size="sm" variant="outline" onClick={() => window.ipcRenderer.openExternal(latest.url)} data-testid="updates-download">
            {t('UPDATES.DOWNLOAD', { version: latest.version })}
          </Button>
        )}
      </div>

      {error && <p className="updates-error" data-testid="updates-error">{error}</p>}

      {result?.mustUpdate && (
        <div className="updates-must-update" data-testid="updates-must-update">{t('UPDATES.MUST_UPDATE')}</div>
      )}

      {result?.releases.map((release) => (
        <div className="updates-release" key={release.version} data-testid="updates-release">
          <div className="updates-release-header">
            <span className="updates-release-title">
              {release.name}
              {release.publishedAt && <span className="updates-release-date">{humanizeDate(release.publishedAt)}</span>}
              {release.security && <span className="updates-security" data-testid="updates-security">{t('UPDATES.SECURITY_FIX')}</span>}
            </span>
          </div>
          <div className="updates-release-notes">
            {release.notes ? <Markdown content={release.notes} allowHtml={false} /> : <p className="updates-description">{t('UPDATES.NO_NOTES')}</p>}
          </div>
        </div>
      ))}
    </StyledWrapper>
  );
};

export default Updates;
