import { useMemo } from 'react';
import { useSelector } from 'react-redux';
import { findCollectionProblems } from 'utils/collection-check';

const useCollectionCheck = (collection) => {
  const { items, environments, root } = collection || {};
  const globalEnvironments = useSelector((state) => state.globalEnvironments.globalEnvironments);

  return useMemo(() => findCollectionProblems({ items, environments, root }, globalEnvironments), [items, environments, root, globalEnvironments]);
};

export default useCollectionCheck;
