import { looksLikeCredentialName } from '@usebruno/common';
import { resolveEnvironmentInheritance } from '@usebruno/common/utils';

// Shorter ones (`1`, `no`) would also match ordinary values of an answer.
const MIN_LENGTH = 4;

const isSecret = ({ name, secret }) => secret || looksLikeCredentialName(name);

/** The values a server may repeat in its answer and must not end up written in a file. */
export const secretValuesOf = ({ collection, globalEnvironments }) => {
  const resolved = (environments, uid) => resolveEnvironmentInheritance({
    environments,
    targetEnvironment: environments?.find((environment) => environment.uid === uid),
    merge: true
  })?.variables || [];
  const variables = [
    ...resolved(collection.environments, collection.activeEnvironmentUid),
    ...resolved(globalEnvironments.globalEnvironments, globalEnvironments.activeGlobalEnvironmentUid),
    ...Object.entries({ ...collection.processEnvVariables, ...collection.runtimeVariables }).map(([name, value]) => ({ name, value }))
  ];
  return new Set(variables.filter((variable) => variable?.name && isSecret(variable)).map(({ value }) => String(value ?? '')).filter((value) => value.length >= MIN_LENGTH));
};
