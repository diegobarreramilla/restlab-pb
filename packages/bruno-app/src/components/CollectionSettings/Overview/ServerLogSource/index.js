import { useState } from 'react';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { browseFiles } from 'providers/ReduxStore/slices/collections/actions';
import useServerLogSource, { setServerLogSource, listDockerContainers } from 'hooks/useServerLogSource';
import StyledWrapper from './StyledWrapper';

const describeSource = (source, t) => {
  if (source.type === 'docker') return t('SERVER_LOGS.SOURCE_DOCKER', { container: source.container });
  return t('SERVER_LOGS.SOURCE_FILE', { file: source.path.split(/[\\/]/).filter(Boolean).pop() });
};

// Where the collection's server writes its logs, so each response can show what the server did for it.
const ServerLogSource = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const source = useServerLogSource(collection);
  const [isOpen, setIsOpen] = useState(false);
  const [containers, setContainers] = useState(null);

  if (source === undefined || !collection.pathname) {
    return null;
  }

  const save = async (nextSource) => {
    try {
      await setServerLogSource(collection.pathname, nextSource);
      setContainers(null);
    } catch (error) {
      toast.error(t('SERVER_LOGS.SAVE_FAILED'));
    }
  };

  const chooseFile = async () => {
    const filePaths = await dispatch(browseFiles([], []));
    const filePath = Array.isArray(filePaths) ? filePaths[0] : null;
    if (filePath) save({ type: 'file', path: filePath, requestIdHeader: Boolean(source?.requestIdHeader) });
  };

  const showContainers = async () => {
    setIsOpen(true);
    setContainers({ loading: true });
    const answer = await listDockerContainers().catch(() => ({ containers: [], error: 'docker-failed' }));
    setContainers(answer);
  };

  const chooseContainer = (container) => save({ type: 'docker', container, requestIdHeader: Boolean(source?.requestIdHeader) });

  const containerList = containers && (
    <div className="source-row" data-testid="server-logs-containers">
      {containers.loading && t('SERVER_LOGS.CONTAINERS_LOADING')}
      {containers.error && t(`SERVER_LOGS.ERROR_${containers.error.toUpperCase().replace(/-/g, '_')}`)}
      {!containers.loading && !containers.error && containers.containers.length === 0 && t('SERVER_LOGS.CONTAINERS_NONE')}
      {!containers.loading && !containers.error && containers.containers.length > 0 && (
        <div className="source-actions">
          {containers.containers.map((name) => (
            <button key={name} type="button" onClick={() => chooseContainer(name)} data-testid="server-logs-container">
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  if (!source) {
    return (
      <StyledWrapper data-testid="server-log-source">
        <button type="button" className="source-summary" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} data-testid="server-logs-setup">
          <span className="flex-1">{t('SERVER_LOGS.SETUP')}</span>
        </button>
        {isOpen && (
          <div className="source-details">
            <div className="source-row">{t('SERVER_LOGS.SETUP_HINT')}</div>
            <div className="source-actions">
              <button type="button" onClick={showContainers} data-testid="server-logs-choose-docker">{t('SERVER_LOGS.CHOOSE_DOCKER')}</button>
              <button type="button" onClick={chooseFile} data-testid="server-logs-choose-file">{t('SERVER_LOGS.CHOOSE_FILE')}</button>
            </div>
            {containerList}
          </div>
        )}
      </StyledWrapper>
    );
  }

  return (
    <StyledWrapper data-testid="server-log-source">
      <button type="button" className="source-summary" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} data-testid="server-logs-toggle">
        <span className="flex-1" data-testid="server-logs-summary">
          {t('SERVER_LOGS.SUMMARY')} · <span className="source-name">{describeSource(source, t)}</span>
        </span>
      </button>
      {isOpen && (
        <div className="source-details" data-testid="server-logs-details">
          {source.type === 'file' && <div className="source-row">{source.path}</div>}
          <div className="source-row">{t('SERVER_LOGS.HOW_IT_READS')}</div>
          <label className="source-row flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="mt-1"
              checked={source.requestIdHeader}
              onChange={(event) => save({ ...source, requestIdHeader: event.target.checked })}
              data-testid="server-logs-request-id"
            />
            <span>{t('SERVER_LOGS.REQUEST_ID')}</span>
          </label>
          <div className="source-actions">
            <button type="button" onClick={showContainers} data-testid="server-logs-change-docker">{t('SERVER_LOGS.CHOOSE_DOCKER')}</button>
            <button type="button" onClick={chooseFile} data-testid="server-logs-change-file">{t('SERVER_LOGS.CHOOSE_FILE')}</button>
            <button type="button" onClick={() => save(null)} data-testid="server-logs-remove">{t('SERVER_LOGS.REMOVE')}</button>
          </div>
          {containerList}
        </div>
      )}
    </StyledWrapper>
  );
};

export default ServerLogSource;
