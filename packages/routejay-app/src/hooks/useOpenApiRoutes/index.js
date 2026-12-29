import { useEffect, useMemo, useState } from 'react';
import jsyaml from 'js-yaml';
import { buildRoutes } from 'utils/openapi-routes';
import useProjectRoutes from 'hooks/useProjectRoutes';
import useWorkspaceApiSpecs from 'hooks/useWorkspaceApiSpecs';

const parseDescription = (content) => {
  try {
    return JSON.parse(content);
  } catch (error) {
    try {
      return jsyaml.load(content);
    } catch (yamlError) {
      return null;
    }
  }
};

// The description a collection is synced with is kept by the main process; it is read once per collection
// and again when a sync changes it.
const useLinkedDescription = (collection) => {
  const syncConfig = collection.routejayConfig?.openapi?.[0];
  const isLinked = Boolean(syncConfig?.sourceUrl);
  const version = syncConfig?.specHash || syncConfig?.lastSyncDate || '';
  const [description, setDescription] = useState(null);

  useEffect(() => {
    if (!isLinked) {
      setDescription(null);
      return;
    }
    let cancelled = false;
    window.ipcRenderer
      ?.invoke('renderer:read-openapi-spec', { collectionPath: collection.pathname })
      .then((result) => {
        if (!cancelled) setDescription(result?.content ? parseDescription(result.content) : null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isLinked, version, collection.pathname]);

  return description;
};

/**
 * The routes the URL bar can suggest for a collection, read from descriptions already on this machine.
 * A collection with a source of its own (the description it is synced with, or the project folder it is
 * linked to) only sees those routes; the descriptions open under API Specs belong to the whole workspace
 * and serve the collections that have nothing of their own. Only those listed in the active workspace
 * count: a description removed from it, or open in another workspace, can still be loaded in the store.
 */
const useOpenApiRoutes = (collection) => {
  const apiSpecs = useWorkspaceApiSpecs();
  const linkedDescription = useLinkedDescription(collection);
  const project = useProjectRoutes(collection);
  const projectDescription = project?.spec;
  const projectName = project?.projectPath?.split(/[\\/]/).filter(Boolean).pop();

  return useMemo(() => {
    const own = [...buildRoutes(linkedDescription, collection.name), ...buildRoutes(projectDescription, projectName)];
    const routes = own.length ? own : apiSpecs.flatMap((apiSpec) => buildRoutes(apiSpec.resolvedJson || apiSpec.json, apiSpec.name));

    const seen = new Set();
    return routes.filter((route) => {
      const key = `${route.method} ${route.baseUrl}${route.path}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [linkedDescription, projectDescription, projectName, apiSpecs, collection.name]);
};

export default useOpenApiRoutes;
