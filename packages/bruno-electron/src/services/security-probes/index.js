const { cloneDeep } = require('lodash');

/**
 * Security probes resend one request of the user's collection in a changed form, to test what the happy path
 * does not: `no-auth` without any credential, `other-environment` with the credentials of another environment
 * and everything else (ids included) from the current one. The functions here decide what is sent; the IPC
 * handler sends it.
 */

// Headers that carry a credential. Proxy-Authorization authenticates to the proxy, not to the server.
const CREDENTIAL_HEADERS = new Set(['authorization', 'cookie', 'x-api-key', 'api-key', 'x-auth-token', 'x-access-token', 'x-csrf-token', 'x-xsrf-token']);

const DATA_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const isCredentialHeader = (name) => typeof name === 'string' && CREDENTIAL_HEADERS.has(name.toLowerCase());

const changesData = (method) => DATA_CHANGING_METHODS.has(String(method || '').toUpperCase());

/** A host on this machine: the only kind probed without the user declaring it theirs. */
const isLocalHostname = (hostname) => {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  return host === 'localhost' || host.endsWith('.localhost') || host === '::1' || /^127(?:\.\d{1,3}){3}$/.test(host);
};

const VARIABLE = /\{\{\s*([^{}\s]+)\s*\}\}/g;

// `process.env.X` and dynamic values (`$randomUUID`, `$oauth2.…`) do not come from an environment.
const variableNamesIn = (value) => {
  const names = new Set();
  const visit = (node) => {
    if (typeof node === 'string') {
      for (const [, name] of node.matchAll(VARIABLE)) {
        if (!name.startsWith('process.env.') && !name.startsWith('$')) names.add(name);
      }
    } else if (Array.isArray(node)) {
      node.forEach(visit);
    } else if (node && typeof node === 'object') {
      Object.values(node).forEach(visit);
    }
  };
  visit(value);
  return names;
};

const requestOf = (item) => (item.draft ? item.draft.request : item.request);

const withoutCredentialHeaders = (headers) => (Array.isArray(headers) ? headers.filter((header) => !isCredentialHeader(header?.name)) : headers);

/**
 * The item and collection with no credential at any level: auth `none` on the request, its folders and the
 * collection, and no credential header anywhere. Both are copies.
 */
const withoutAuthentication = (item, collection) => {
  const itemCopy = cloneDeep(item);
  const collectionCopy = cloneDeep(collection);

  const request = requestOf(itemCopy);
  request.auth = { mode: 'none' };
  request.headers = withoutCredentialHeaders(request.headers);

  const strip = (root) => {
    if (!root?.request) return;
    root.request.auth = { mode: 'none' };
    root.request.headers = withoutCredentialHeaders(root.request.headers);
  };
  strip(collectionCopy.root);
  strip(collectionCopy.draft?.root);
  const visit = (items) => (items || []).forEach((child) => {
    if (child.type !== 'folder') return;
    strip(child.root);
    strip(child.draft);
    visit(child.items);
  });
  visit(collectionCopy.items);

  return { item: itemCopy, collection: collectionCopy };
};

/**
 * The variables a prepared request takes its credentials from: those in its effective auth and in its
 * credential headers. `prepareRequest` has already resolved `inherit` into `auth`.
 */
const credentialVariableNames = (preparedAuth, preparedHeaders) => {
  const names = variableNamesIn(preparedAuth || {});
  for (const [name, value] of Object.entries(preparedHeaders || {})) {
    if (isCredentialHeader(name)) variableNamesIn(value).forEach((variable) => names.add(variable));
  }
  return [...names];
};

/**
 * The variables for an `other-environment` probe: the current environment's, with the credential variables
 * taken from the other one. Returns an error code when the probe could not differ from a normal send.
 */
const otherEnvironmentVariables = ({ credentialNames, envVars, otherEnvVars, runtimeVariables, requestVariableNames }) => {
  if (!credentialNames.length) return { error: 'no-credential-variables' };
  const shadowed = credentialNames.filter((name) => requestVariableNames.has(name));
  if (shadowed.length) return { error: 'credentials-not-in-environment', names: shadowed };
  const missing = credentialNames.filter((name) => !Object.prototype.hasOwnProperty.call(otherEnvVars, name));
  if (missing.length) return { error: 'credentials-missing-in-other-environment', names: missing };

  const merged = { ...envVars };
  const runtime = { ...runtimeVariables };
  for (const name of credentialNames) {
    merged[name] = otherEnvVars[name];
    // A runtime variable would win over the environment and send the current user's credential.
    delete runtime[name];
  }
  return { envVars: merged, runtimeVariables: runtime };
};

module.exports = {
  isCredentialHeader,
  changesData,
  isLocalHostname,
  variableNamesIn,
  withoutAuthentication,
  credentialVariableNames,
  otherEnvironmentVariables
};
