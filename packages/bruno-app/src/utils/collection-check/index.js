import { checkCollection } from '@usebruno/common';

/**
 * Things in an open collection that will go wrong when a request is sent. Computed on this machine from what is
 * already loaded; a variable of any global environment counts as defined.
 */
export const findCollectionProblems = ({ items, environments, root }, globalEnvironments) => {
  const externalVariableNames = (globalEnvironments || []).flatMap((environment) =>
    (environment.variables || []).map((variable) => variable.name));
  return checkCollection({ items, environments, root }, { externalVariableNames });
};
