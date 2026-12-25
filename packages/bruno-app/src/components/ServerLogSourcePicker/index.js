import { useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import useServerLogSource, { setServerLogSource, chooseServerLogFile, listDockerContainers } from 'hooks/useServerLogSource';
import { serverLogErrorKey } from 'utils/server-logs';
import StyledWrapper from './StyledWrapper';

/**
 * Chooses where the collection's server writes its logs: a running Docker container or a log file. With
 * `localPort`, the container that answers on that port goes first and says so. `children` are further
 * actions for the same row, and `onChosen` runs once a source is saved.
 */
const ServerLogSourcePicker = ({ collection, localPort = null, onChosen, dockerTestId, fileTestId, children }) => {
  const { t } = useTranslation();
  const source = useServerLogSource(collection);
  const [containers, setContainers] = useState(null);

  const saveWith = async (saveSource) => {
    try {
      const saved = await saveSource();
      setContainers(null);
      if (saved) onChosen?.(saved);
    } catch (error) {
      toast.error(t('SERVER_LOGS.SAVE_FAILED'));
    }
  };

  const requestIdHeader = Boolean(source?.requestIdHeader);
  // Cancelling the file dialog gives back the source there was before, which is not a choice.
  const chooseFile = () => saveWith(async () => {
    const saved = await chooseServerLogFile(collection.pathname, requestIdHeader);
    return saved?.type === 'file' && saved.path !== source?.path ? saved : null;
  });
  const chooseContainer = (container) => saveWith(() => setServerLogSource(collection.pathname, { type: 'docker', container, requestIdHeader }));

  const showContainers = async () => {
    setContainers({ loading: true });
    setContainers(await listDockerContainers().catch(() => ({ containers: [], error: 'docker-failed' })));
  };

  const answersHere = (container) => localPort !== null && container.ports.includes(localPort);
  const listed = containers?.containers ? [...containers.containers].sort((a, b) => Number(answersHere(b)) - Number(answersHere(a))) : [];

  return (
    <StyledWrapper>
      <div className="picker-actions">
        <button type="button" onClick={showContainers} data-testid={dockerTestId}>{t('SERVER_LOGS.CHOOSE_DOCKER')}</button>
        <button type="button" onClick={chooseFile} data-testid={fileTestId}>{t('SERVER_LOGS.CHOOSE_FILE')}</button>
        {children}
      </div>
      {containers && (
        <div className="picker-containers" data-testid="server-logs-containers">
          {containers.loading && t('SERVER_LOGS.CONTAINERS_LOADING')}
          {containers.error && t(serverLogErrorKey(containers.error), { defaultValue: t('SERVER_LOGS.ERROR_DOCKER_FAILED') })}
          {!containers.loading && !containers.error && listed.length === 0 && t('SERVER_LOGS.CONTAINERS_NONE')}
          {listed.length > 0 && (
            <div className="picker-list">
              {listed.map((container) => (
                <button key={container.name} type="button" onClick={() => chooseContainer(container.name)} data-testid="server-logs-container">
                  {container.name}
                  {answersHere(container) && <span className="picker-hint"> · {t('SERVER_LOGS.CONTAINER_FOR_PORT', { port: localPort })}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </StyledWrapper>
  );
};

export default ServerLogSourcePicker;
