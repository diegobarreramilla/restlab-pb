import { isSensitiveName } from '@routejay/common';
import { flattenItems } from 'utils/collections';
import { readJourney } from 'utils/journey';

/**
 * The environment a collection lacks to call the project it is linked to on this machine: the address of its server
 * and the variables its requests use and nothing defines. Nothing is created here: the user reviews it first.
 */

const DEFAULT_SERVER_VARIABLE = 'baseUrl';
const DEFAULT_NAME = 'Local';

const normalized = (name) => name.replace(/[^a-z0-9]/gi, '').toLowerCase();

const namesOf = (variables) => (variables || []).map(({ name }) => name);
const rootVariablesOf = (holder) => {
  const root = holder.draft?.root || (holder.type === 'folder' && holder.draft) || holder.root;
  return namesOf(root?.request?.vars?.req);
};

const definedNames = (collection, globalVariables) => new Set([
  ...Object.keys(globalVariables || {}),
  ...Object.keys(collection.runtimeVariables || {}),
  ...(collection.environments || []).flatMap(({ variables }) => namesOf(variables)),
  ...rootVariablesOf(collection),
  ...flattenItems(collection.items || []).filter(({ type }) => type === 'folder').flatMap(rootVariablesOf)
]);

const freeName = (environments) => {
  const taken = new Set(environments.map(({ name }) => name.toLowerCase()));
  let name = DEFAULT_NAME;
  for (let counter = 2; taken.has(name.toLowerCase()); counter++) name = `${DEFAULT_NAME} ${counter}`;
  return name;
};

/**
 * `null` when the collection already has what it needs. `address` says how a variable takes the server's address:
 * `full` (`{{baseUrl}}/users`) or `host` (`http://{{host}}/users`).
 */
export const proposeLocalEnvironment = (project, collection, globalVariables) => {
  const { servers = [], variables: examples = [] } = project.localSetup || {};
  const environments = collection.environments || [];
  const defined = definedNames(collection, globalVariables);
  const { nodes, givers } = readJourney(collection);

  const missing = new Map();
  nodes.forEach(({ url, uses }) => {
    const [, scheme, serverName] = url.match(/^\s*(https?:\/\/)?\{\{\s*([^{}\s]+)\s*\}\}(?=[/?#]|\s*$)/i) || [];
    uses.filter((name) => !defined.has(name) && !givers.has(name)).forEach((name) => {
      if (name === serverName) missing.set(name, scheme ? 'host' : 'full');
      else if (!missing.has(name)) missing.set(name, null);
    });
  });
  if (!nodes.size && !defined.has(DEFAULT_SERVER_VARIABLE)) missing.set(DEFAULT_SERVER_VARIABLE, 'full');

  const variables = [...missing].map(([name, address]) => {
    const example = address ? null : examples.find((each) => normalized(each.name) === normalized(name));
    const secret = !address && isSensitiveName(name);
    return { name, address, secret, value: secret ? '' : example?.value || '', location: example?.location };
  });
  // With environments of its own, a variable that is not the server's belongs in them.
  if (!variables.length || (environments.length && !variables.some(({ address }) => address))) return null;

  variables.sort((a, b) => Boolean(b.address) - Boolean(a.address));
  return { name: freeName(environments), servers, variables };
};

/** The value a variable takes from the address the user confirms. */
export const addressFor = (address, server) => {
  const url = server.trim().replace(/\/+$/, '');
  return address === 'host' ? url.replace(/^[a-z]+:\/\//i, '') : url;
};
