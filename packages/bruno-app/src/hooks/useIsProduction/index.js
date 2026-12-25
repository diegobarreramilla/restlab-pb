import { useSelector } from 'react-redux';
import { getGlobalEnvironmentUids, hasProductionGlobal, isProductionEnvironment } from '@usebruno/common/utils';

/**
 * Whether an environment is marked as production or inherits from one that is, and whether the mark is its own.
 * With a collection path it is an environment of that collection; without one, a global environment.
 */
const useIsProduction = ({ environment, environments, collectionPath }) => {
  const marks = useSelector((state) => state.app.productionMarks);
  if (!environment) return { isProduction: false, isMarked: false };

  const isProductionIn = (scope) => (collectionPath
    ? isProductionEnvironment({ marks, folder: collectionPath, environments: scope, environment })
    : hasProductionGlobal(marks, getGlobalEnvironmentUids({ globalEnvironments: scope, activeGlobalEnvironmentUid: environment.uid })));

  return { isProduction: isProductionIn(environments), isMarked: isProductionIn([environment]) };
};

export default useIsProduction;
