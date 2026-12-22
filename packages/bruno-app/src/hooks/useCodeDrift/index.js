import { useMemo } from 'react';
import useProjectRoutes from 'hooks/useProjectRoutes';
import { findCodeDrift, savedRequestsOf } from 'utils/code-drift';

/**
 * The differences between a collection and the routes of its linked project. They are worked out again only
 * when the project's routes or the saved requests change, not on each response or unsaved edit.
 */
const useCodeDrift = (collection) => {
  const project = useProjectRoutes(collection);
  const signature = JSON.stringify(savedRequestsOf(collection.items));
  return useMemo(() => findCodeDrift(project, JSON.parse(signature)), [project, signature]);
};

export default useCodeDrift;
