import cloneDeep from 'lodash/cloneDeep';
import { resolveEnvironmentInheritance } from '@usebruno/common/utils';
import { findEnvironmentInCollection, getGlobalEnvironmentVariables } from 'utils/collections';
import { uuid } from 'utils/common';

export const SECURITY_FOLDER_NAME = 'Security';

const DATA_CHANGING_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];
// Keep in step with CREDENTIAL_HEADERS in bruno-electron/src/services/security-probes: the main process
// strips these when it probes, and a saved probe must not inherit them.
const CREDENTIAL_HEADERS = ['authorization', 'cookie', 'x-api-key', 'api-key', 'x-auth-token', 'x-access-token', 'x-csrf-token', 'x-xsrf-token'];
const REFUSED_ASSERTION = 'in 401, 403';

const requestOf = (item) => item.draft?.request || item.request;

export const changesData = (item) => DATA_CHANGING_METHODS.includes(String(requestOf(item)?.method || '').toUpperCase());

const isCredentialHeader = (header) => CREDENTIAL_HEADERS.includes(String(header?.name || '').toLowerCase());

/**
 * What a probe's answer means. `finding`: the server answered with data it should have refused.
 * `refused`: 401 or 403. `other`: any other answer, which says nothing either way.
 */
export const probeVerdict = (result) => {
  if (!result || result.error) return 'error';
  if (result.status === 401 || result.status === 403) return 'refused';
  if (result.status >= 200 && result.status < 300 && result.size > 0) return 'finding';
  return 'other';
};

/** The environments a request can be probed as: every environment of the collection but the active one. */
export const otherEnvironments = (collection) => (collection.environments || []).filter((environment) => environment.uid !== collection.activeEnvironmentUid);

const resolvedEnvironment = (collection, environmentUid) => resolveEnvironmentInheritance({
  environments: collection.environments,
  targetEnvironment: findEnvironmentInCollection(collection, environmentUid)
});

/** The parameters of `renderer:security-probe:run`, built from the collection as a normal send builds them. */
export const buildProbeParams = ({ item, collection, globalEnvironments, mode, otherEnvironmentUid, allowDataChange }) => {
  const collectionCopy = cloneDeep(collection);
  collectionCopy.globalEnvironmentVariables = getGlobalEnvironmentVariables(globalEnvironments);
  return {
    mode,
    item: cloneDeep(item),
    collection: collectionCopy,
    environment: resolvedEnvironment(collectionCopy, collectionCopy.activeEnvironmentUid),
    otherEnvironment: mode === 'other-environment' ? resolvedEnvironment(collectionCopy, otherEnvironmentUid) : undefined,
    runtimeVariables: collectionCopy.runtimeVariables,
    allowDataChange
  };
};

// A saved probe in the Security folder still inherits the collection's headers and auth.
const inheritedCredentialHeaders = (collection) => {
  const root = collection.draft?.root || collection.root;
  return (root?.request?.headers || []).filter((header) => header.enabled !== false && isCredentialHeader(header));
};

const VARIABLE = /\{\{\s*([^{}\s]+)\s*\}\}/g;

// Writes in the values of the active environment, so the request keeps asking for the same object whichever
// environment runs it. Credentials and secret values stay variables.
const writeInValues = (node, values) => {
  if (typeof node === 'string') return node.replace(VARIABLE, (match, name) => (Object.prototype.hasOwnProperty.call(values, name) ? values[name] : match));
  if (Array.isArray(node)) return node.map((child) => writeInValues(child, values));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, writeInValues(child, values)]));
  return node;
};

const docsFor = ({ mode, environmentName, otherEnvironmentName }) => (mode === 'no-auth'
  ? 'Security probe: this request is sent without credentials. The server must refuse it with 401 or 403.'
  : `Security probe: run it with the environment "${otherEnvironmentName}". It asks for what "${environmentName}" can read, so the server must refuse it with 401 or 403.`);

/**
 * The request to save in the Security folder for a probe that found something: the same request, with an
 * assertion that fails until the server refuses it. Returns `{ error }` when a saved copy could not repeat the
 * probe faithfully.
 */
export const buildSecurityProbeRequest = ({ item, collection, mode, otherEnvironmentUid, credentialNames = [] }) => {
  const request = cloneDeep(requestOf(item));
  const environment = findEnvironmentInCollection(collection, collection.activeEnvironmentUid);
  const otherEnvironment = otherEnvironmentUid ? findEnvironmentInCollection(collection, otherEnvironmentUid) : null;

  if (mode === 'no-auth') {
    if (inheritedCredentialHeaders(collection).length) return { error: 'inherited-credential-headers' };
    request.auth = { mode: 'none' };
    request.headers = (request.headers || []).filter((header) => !isCredentialHeader(header));
  } else {
    const resolved = resolvedEnvironment(collection, collection.activeEnvironmentUid);
    const values = {};
    for (const variable of [...(resolved?.inheritedVariables || []), ...(resolved?.variables || [])]) {
      if (variable.enabled && !variable.secret && !credentialNames.includes(variable.name)) values[variable.name] = String(variable.value ?? '');
    }
    request.url = writeInValues(request.url, values);
    request.params = writeInValues(request.params || [], values);
    request.body = writeInValues(request.body, values);
    request.headers = (request.headers || []).map((header) => (isCredentialHeader(header) ? header : writeInValues(header, values)));
  }

  request.assertions = [...(request.assertions || []), { uid: uuid(), name: 'res.status', value: REFUSED_ASSERTION, enabled: true }];
  request.docs = docsFor({ mode, environmentName: environment?.name, otherEnvironmentName: otherEnvironment?.name });

  const suffix = mode === 'no-auth' ? 'without credentials' : `as ${otherEnvironment?.name || 'another environment'}`;
  return { name: `${item.name} (${suffix})`, request, settings: cloneDeep(item.draft?.settings ?? item.settings) };
};
