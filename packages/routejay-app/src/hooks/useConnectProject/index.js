import { useState } from 'react';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { browseDirectory } from 'providers/ReduxStore/slices/collections/actions';
import { describeProjectRead, inspectProject, linkProject } from 'hooks/useProjectRoutes';
import useServerLogSource, { listDockerContainers, setServerLogSource } from 'hooks/useServerLogSource';
import i18n from 'src/i18n';

const portOf = ({ url }) => {
  const { port, protocol } = new URL(url);
  return Number(port || (protocol === 'https:' ? 443 : 80));
};

/** The running container that answers on one of the addresses, the most reliable address first; `null` without one. */
export const containerFor = (servers, containers) => {
  for (const server of servers) {
    const container = containers.find(({ ports }) => ports.includes(portOf(server)));
    if (container) return { name: container.name, url: server.url };
  }
  return null;
};

/**
 * Links a collection to the folder the user chooses. When the folder holds several backends, or one of the
 * running containers answers on its address, `choices` has what was found until the user confirms or closes it;
 * otherwise the folder is linked at once. Docker is only asked while the collection has no source of logs.
 */
const useConnectProject = (collection) => {
  const dispatch = useDispatch();
  const logSource = useServerLogSource(collection);
  const [choices, setChoices] = useState(null);

  const connect = async ({ projectPath, container }) => {
    setChoices(null);
    try {
      toast(describeProjectRead(await linkProject(collection.pathname, projectPath)));
    } catch (error) {
      toast.error(i18n.t('PROJECT_ROUTES.CONNECT_FAILED'));
      return;
    }
    if (!container) return;
    try {
      await setServerLogSource(collection.pathname, { type: 'docker', container: container.name, requestIdHeader: false });
    } catch (error) {
      toast.error(i18n.t('SERVER_LOGS.SAVE_FAILED'));
    }
  };

  const chooseFolder = async () => {
    const projectPath = await dispatch(browseDirectory());
    if (!projectPath) return;

    const [project, docker] = await Promise.all([
      inspectProject(projectPath).catch(() => ({ projectPath, servers: [], parts: [] })),
      logSource === null ? listDockerContainers().catch(() => null) : null
    ]);
    const found = [project, ...project.parts].map(({ servers, projectPath, folder, frameworks, routeCount }) => ({
      projectPath, folder, frameworks, routeCount, container: containerFor(servers, docker?.containers || [])
    }));
    if (found.length > 1 || found[0].container) setChoices(found);
    else await connect(found[0]);
  };

  return { chooseFolder, choices, connect, close: () => setChoices(null) };
};

export default useConnectProject;
