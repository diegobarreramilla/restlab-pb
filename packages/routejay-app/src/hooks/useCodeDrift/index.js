import { useMemo } from 'react';
import useProjectRoutes from 'hooks/useProjectRoutes';
import { describesRequests, findCodeDrift, savedRequestsOf, savedSettingsOf } from 'utils/code-drift';

/**
 * The differences between a collection and the routes of its linked project, and that project. They are worked out again only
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
  const findings = useMemo(() => {
    const saved = JSON.parse(signature);
    return findCodeDrift(project, saved.items, saved.root);
  }, [project, signature]);
  return { project, findings };
};

export default useCodeDrift;
