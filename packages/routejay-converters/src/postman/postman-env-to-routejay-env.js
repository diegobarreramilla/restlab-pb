import each from 'lodash/each';
import { invalidVariableCharacterRegex } from '../constants';
import { uuid } from '../common';
import { transformDescription } from './helpers/values';

const isSecret = (variable) => {
  return variable.type === 'secret' || variable.secret === true;
};

const importPostmanEnvironmentVariables = (routejayEnvironment, values = []) => {
  routejayEnvironment.variables = routejayEnvironment.variables || [];

  each(values.filter((i) => !(i.key == null && i.value == null)), (i) => {
    const routejayEnvironmentVariable = {
      uid: uuid(),
      name: (i.key ?? '').replace(invalidVariableCharacterRegex, '_'),
      value: i.value ?? '',
      enabled: i.enabled ?? true,
      type: 'text',
      secret: isSecret(i),
      description: transformDescription(i.description)
    };

    routejayEnvironment.variables.push(routejayEnvironmentVariable);
  });
};

const importPostmanEnvironment = (environment) => {
  const routejayEnvironment = {
    name: environment.name,
    variables: []
  };

  importPostmanEnvironmentVariables(routejayEnvironment, environment.values);
  return routejayEnvironment;
};

export const postmanToRoutejayEnvironment = (postmanEnvironment) => {
  try {
    return importPostmanEnvironment(postmanEnvironment);
  } catch (err) {
    throw new Error('Unable to parse the postman environment json file', { cause: err });
  }
};

export default postmanToRoutejayEnvironment;
