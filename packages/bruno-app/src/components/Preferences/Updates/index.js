import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import Button from 'ui/Button';
import Markdown from 'components/MarkDown';
import { humanizeDate } from 'utils/common';
import { callIpc } from 'utils/common/ipc';
import { savePreferences } from 'providers/ReduxStore/slices/app';
import { version as installedVersion } from '../../../../package.json';
import { updateCheckFailureMessage } from './updateErrors';
import StyledWrapper from './StyledWrapper';

// What the automatic updater found (app/auto-update.js in the main process) and what the user can do with it.
const UpdateStatus = ({ status, t }) => {
  const update = status?.update;
  if (!update) return null;
  const { version, mandatory, url } = update;
  const act = (channel) => callIpc(channel).catch(() => toast.error(t('UPDATES.ACTION_FAILED')));

  return (
    <div className={`updates-current ${mandatory ? 'mandatory' : ''}`} data-testid="updates-current">
      <p>
        {status.state === 'downloading' && t('UPDATES.DOWNLOADING', { version })}
        {status.state === 'ready' && t(mandatory ? 'UPDATES.READY_MANDATORY' : 'UPDATES.READY', { version })}
        {status.state === 'available' && t(mandatory ? 'UPDATES.AVAILABLE_MANDATORY' : 'UPDATES.AVAILABLE', { version })}
      </p>
      {status.error === 'DOWNLOAD_FAILED' && <p className="updates-error">{t('UPDATES.DOWNLOAD_FAILED')}</p>}
      <div className="flex items-center gap-2 mt-2">
        {status.state === 'ready' && (
          <Button size="sm" onClick={() => act('renderer:updates:install-now')} data-testid="updates-install-now">
            {t('UPDATES.RESTART_AND_INSTALL')}
          </Button>
        )}
        {status.state === 'available' && (
          <Button size="sm" onClick={() => window.ipcRenderer.openExternal(url)} data-testid="updates-open-download">
            {t('UPDATES.DOWNLOAD', { version })}
          </Button>
        )}
        {!mandatory && status.state !== 'downloading' && (
          <>
            <Button size="sm" variant="ghost" color="secondary" onClick={() => act('renderer:updates:postpone')} data-testid="updates-postpone">
              {t('UPDATES.POSTPONE')}
            </Button>
            <Button size="sm" variant="ghost" color="secondary" onClick={() => act('renderer:updates:skip')} data-testid="updates-skip">
              {t('UPDATES.SKIP_VERSION')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
};

const Updates = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const preferences = useSelector((state) => state.app.preferences);
  const status = useSelector((state) => state.app.updateStatus);
  const automatic = preferences?.updates?.automatic !== false;
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const toggleAutomatic = () => {
    dispatch(savePreferences({ ...preferences, updates: { ...preferences.updates, automatic: !automatic } }))
      .catch(() => toast.error(t('COMMON.FAILED_TO_SAVE_PREFERENCES')));
  };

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
  const busy = status?.state === 'downloading' || status?.state === 'ready';

  // Takes the release instead of reading `latest`: the React Compiler would read its fields on every render,
  // and there is none until the user looks for updates
  const getRelease = ({ version, url }) => {
    if (status?.inPlace) {
      callIpc('renderer:updates:download', version).catch(() => toast.error(t('UPDATES.ACTION_FAILED')));
    } else {
      window.ipcRenderer.openExternal(url);
    }
  };

  return (
    <StyledWrapper className="w-full" data-testid="updates">
      <div className="updates-section-title">{t('UPDATES.TITLE')}</div>
      <p className="updates-description">{t('UPDATES.INSTALLED_VERSION', { version: result?.currentVersion ?? installedVersion })}</p>

      <label className="flex items-center gap-2 mt-3 cursor-pointer" htmlFor="updates-automatic">
        <input id="updates-automatic" type="checkbox" checked={automatic} onChange={toggleAutomatic} data-testid="updates-automatic" />
        {t('UPDATES.AUTOMATIC')}
      </label>
      <p className="updates-description mt-1">{t('UPDATES.AUTOMATIC_HINT')}</p>
      <p className="updates-description mt-1">{t('UPDATES.SECURITY_ALWAYS')}</p>

      <UpdateStatus status={status} t={t} />

      <div className="updates-status flex items-center gap-3">
        <Button size="sm" onClick={check} loading={checking} data-testid="updates-check">
          {t('UPDATES.CHECK')}
        </Button>
        {result && !latest && <span data-testid="updates-up-to-date">{t('UPDATES.UP_TO_DATE')}</span>}
        {result && latest && !busy && (
          <Button size="sm" variant="outline" onClick={() => getRelease(latest)} data-testid="updates-download">
            {status?.inPlace ? t('UPDATES.DOWNLOAD_AND_INSTALL', { version: latest.version }) : t('UPDATES.DOWNLOAD', { version: latest.version })}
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
