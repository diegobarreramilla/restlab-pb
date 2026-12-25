import { useMemo } from 'react';
import useProjectRoutes from 'hooks/useProjectRoutes';
import { describesRequests, findCodeDrift, savedRequestsOf, savedSettingsOf } from 'utils/code-drift';

/**
 * The differences between a collection and the routes of its linked project. They are worked out again only
 * when the project's routes or the saved requests change, not on each response or unsaved edit.
 */
const useCodeDrift = (collection) => {
  const project = useProjectRoutes(collection);
  const { items, root } = collection;
  const withContents = describesRequests(project);
  const signature = useMemo(
    () => JSON.stringify({ items: savedRequestsOf(items, { withContents }), root: withContents ? savedSettingsOf({ root }) : undefined }),
    [items, root, withContents]
  );
  return useMemo(() => {
    const saved = JSON.parse(signature);
    return findCodeDrift(project, saved.items, saved.root);
  }, [project, signature]);
};

export default useCodeDrift;
