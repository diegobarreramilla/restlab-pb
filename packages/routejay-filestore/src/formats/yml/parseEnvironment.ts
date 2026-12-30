import type { Environment as RoutejayEnvironment, EnvironmentVariable as RoutejayEnvironmentVariable } from '@routejay/schema-types/collection/environment';
import type { Environment } from '@opencollection/types/config/environments';
import type { Variable, SecretVariable } from '@opencollection/types/common/variables';
import { parseYml } from './utils';
import { uuid, ensureString } from '../../utils';
import { isTypedValue, fromOpenCollectionTypedValue } from './common/datatype';
import { validatedEnvironmentExtendsFrom } from '@routejay/common/utils';

const isSecretVariable = (v: Variable | SecretVariable): v is SecretVariable => {
  return 'secret' in v && v.secret === true;
};

export const toRoutejayEnvironmentVariables = (variables: (Variable | SecretVariable)[] | null | undefined): RoutejayEnvironmentVariable[] => {
  if (!variables?.length) {
    return [];
  }

  return variables.map((v): RoutejayEnvironmentVariable => {
    if (isSecretVariable(v)) {
      const variable: RoutejayEnvironmentVariable = {
        uid: uuid(),
        name: ensureString(v.name),
        value: '',
        type: 'text',
        enabled: v.disabled !== true,
        secret: true
      };

      if (v.type && v.type !== 'string' && v.type !== 'null') {
        variable.dataType = v.type;
      }

      if (v.description) {
        variable.description = typeof v.description === 'string' ? v.description : (v.description as any)?.content || '';
      }

      return variable;
    }

    const variable: RoutejayEnvironmentVariable = {
      uid: uuid(),
      name: ensureString(v.name),
      value: '',
      type: 'text',
      enabled: v.disabled !== true,
      secret: false
    };

    if (isTypedValue(v.value)) {
      Object.assign(variable, fromOpenCollectionTypedValue(v.value));
    } else {
      variable.value = ensureString(v.value);
    }

    if (v.description) {
      variable.description = typeof v.description === 'string' ? v.description : (v.description as any)?.content || '';
    }

    return variable;
  });
};

const toRoutejayExternalSecrets = (externalSecrets: any): RoutejayEnvironment['externalSecrets'] | undefined => {
  if (!externalSecrets || typeof externalSecrets !== 'object') {
    return undefined;
  }

  const variables = Array.isArray(externalSecrets.variables)
    ? externalSecrets.variables.map((variable: any) => {
        const result: Record<string, string> = { name: ensureString(variable?.name) };
        Object.keys(variable || {}).forEach((key) => {
          if (key !== 'name') {
            result[key] = ensureString(variable[key]);
          }
        });
        return result;
      })
    : [];

  return { type: ensureString(externalSecrets.type), variables } as RoutejayEnvironment['externalSecrets'];
};

const parseEnvironment = (ymlString: string): RoutejayEnvironment => {
  try {
    const ocEnvironment: Environment = parseYml(ymlString);

    const routejayEnvironment: RoutejayEnvironment = {
      uid: uuid(),
      name: ensureString(ocEnvironment.name, 'Untitled Environment'),
      variables: toRoutejayEnvironmentVariables(ocEnvironment.variables),
      color: ocEnvironment.color || null
    };

    const ocEnvironmentExtendsFrom = validatedEnvironmentExtendsFrom(ocEnvironment.extends);
    if (ocEnvironmentExtendsFrom) {
      routejayEnvironment.extends = ocEnvironmentExtendsFrom;
    }

    const externalSecrets = toRoutejayExternalSecrets((ocEnvironment as any).externalSecrets);
    if (externalSecrets) {
      routejayEnvironment.externalSecrets = externalSecrets;
    }

    return routejayEnvironment;
  } catch (error) {
    console.error('Error parsing environment:', error);
    throw error;
  }
};

export default parseEnvironment;
