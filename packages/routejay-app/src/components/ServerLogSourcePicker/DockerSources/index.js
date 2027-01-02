import { useTranslation } from 'react-i18next';
import useToolAnswer from 'hooks/useToolAnswer';
import { listDockerContainers } from 'hooks/useServerLogSource';
import { serverLogErrorKey } from 'utils/server-logs';

/** The containers running now. With `localPort`, the one that answers on that port goes first and says so. */
const DockerSources = ({ localPort, onChoose }) => {
  const { t } = useTranslation();
  const { isLoading, containers = [], error } = useToolAnswer(() => listDockerContainers(), '');

  const answersHere = (container) => localPort !== null && container.ports.includes(localPort);
  const listed = [...containers].sort((a, b) => Number(answersHere(b)) - Number(answersHere(a)));

  return (
    <div className="picker-panel" data-testid="server-logs-containers">
      {isLoading && t('SERVER_LOGS.CONTAINERS_LOADING')}
      {error && t(serverLogErrorKey(error), { defaultValue: t('SERVER_LOGS.ERROR_DOCKER_FAILED') })}
      {!isLoading && !error && listed.length === 0 && t('SERVER_LOGS.CONTAINERS_NONE')}
      {listed.length > 0 && (
        <div className="picker-list">
          {listed.map((container) => (
            <button
              key={container.name}
              type="button"
              onClick={() => onChoose({ type: 'docker', container: container.name })}
              data-testid="server-logs-container"
            >
              {container.name}
              {answersHere(container) && <span className="picker-hint"> · {t('SERVER_LOGS.CONTAINER_FOR_PORT', { port: localPort })}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default DockerSources;
