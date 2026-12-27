import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import TextInput from 'ui/TextInput';
import { forgetServerDescription, readServerDescription } from 'hooks/useProjectRoutes';
import { getAllVariables, getGlobalEnvironmentVariables } from 'utils/collections';
import { formatIpcError } from 'utils/common/error';
import { flattenRequests } from 'utils/openapi-routes';
import { describeLookupFailure, hostOf, serverOriginOf } from 'utils/openapi-routes/discovery';
import { interpolateUrl } from 'utils/url';
import StyledWrapper from './StyledWrapper';

const isLocal = (origin) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(new URL(origin).hostname);

/**
 * Reads what each route takes (bodies, parameters, authentication) from the description the project's server publishes
 * while it runs. The server is asked only when the user confirms its address here.
 */
const ServerDescription = ({ collection, project }) => {
  const { t } = useTranslation();
  const { globalEnvironments, activeGlobalEnvironmentUid } = useSelector((state) => state.globalEnvironments);
  const [address, setAddress] = useState(null);
  const [isReading, setIsReading] = useState(false);
  const isRead = project.source === 'server';

  const originOf = (typed) => {
    const globalEnvironmentVariables = getGlobalEnvironmentVariables({ globalEnvironments, activeGlobalEnvironmentUid });
    const variables = getAllVariables({ ...collection, globalEnvironmentVariables });
    // The path is what tells a server from a word half typed; the address of a server alone has none
    return serverOriginOf(`${typed.trim().replace(/\/+$/, '')}/`, (url) => interpolateUrl({ url, variables }));
  };
  const usedLocalServer = () => {
    const urls = new Set(flattenRequests(collection.items).map((item) => (item.draft?.request || item.request).url));
    for (const url of urls) {
      const origin = originOf(url.split(/[?#]/)[0]);
      if (origin && isLocal(origin)) return origin;
    }
    return '';
  };

  const read = async (origin) => {
    setIsReading(true);
    try {
      const { error } = await readServerDescription(collection, origin);
      if (error) {
        toast(describeLookupFailure(error, hostOf(origin)));
        return;
      }
      setAddress(null);
      toast.success(t('PROJECT_ROUTES.SERVER_READ', { host: hostOf(origin) }));
    } catch (error) {
      toast.error(formatIpcError(error));
    } finally {
      setIsReading(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    read(originOf(address));
  };

  if (address === null) {
    return (
      <StyledWrapper>
        {isRead && (
          <div className="project-row" data-testid="project-routes-server-source">
            {t('PROJECT_ROUTES.READ_FROM_SERVER', { url: project.specUrl, date: new Date(project.readAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) })}
          </div>
        )}
        <div className="project-actions">
          {isRead && (
            <button type="button" disabled={isReading} onClick={() => read(new URL(project.specUrl).origin)} data-testid="project-routes-server-again">
              {t('PROJECT_ROUTES.SERVER_READ_AGAIN')}
            </button>
          )}
          <button type="button" onClick={() => setAddress(isRead ? new URL(project.specUrl).origin : usedLocalServer())} data-testid="project-routes-server-open">
            {isRead ? t('PROJECT_ROUTES.SERVER_CHANGE') : t('PROJECT_ROUTES.SERVER_OPEN')}
          </button>
          {isRead && (
            <button type="button" onClick={() => forgetServerDescription(collection)} data-testid="project-routes-server-forget">
              {t('PROJECT_ROUTES.SERVER_FORGET')}
            </button>
          )}
        </div>
      </StyledWrapper>
    );
  }

  return (
    <StyledWrapper>
      <form onSubmit={submit} data-testid="project-routes-server-form">
        <TextInput
          id={`project-routes-server-${collection.uid}`}
          label={t('PROJECT_ROUTES.SERVER_ADDRESS')}
          description={t('PROJECT_ROUTES.SERVER_ADDRESS_HINT')}
          placeholder="http://localhost:3000"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          data-testid="project-routes-server-address"
        />
        <div className="project-actions">
          <button type="submit" disabled={isReading || !originOf(address)} data-testid="project-routes-server-read">{t('PROJECT_ROUTES.SERVER_READ_ACTION')}</button>
          <button type="button" onClick={() => setAddress(null)}>{t('COMMON.CANCEL')}</button>
        </div>
      </form>
    </StyledWrapper>
  );
};

export default ServerDescription;
