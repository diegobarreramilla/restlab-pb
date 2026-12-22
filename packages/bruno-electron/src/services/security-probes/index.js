const { cloneDeep } = require('lodash');
const { isCredentialHeaderName, isDataChangingMethod, looksLikeCredentialName } = require('@usebruno/common');

/**
 * Security probes resend one request of the user's collection in a changed form, to test what the happy path
 * does not: `no-auth` without any credential, `other-environment` with the credentials of another environment
 * and everything else (ids included) from the current one. The functions here decide what is sent; the IPC
 * handler sends it. What counts as a credential comes from `@usebruno/common`, which the app reads too.
 */

const changesData = isDataChangingMethod;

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

const withoutCredentialHeaders = (headers) => (Array.isArray(headers) ? headers.filter((header) => !isCredentialHeaderName(header?.name)) : headers);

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
  // `prepareRequest` merges headers from the request's copy in the tree, so the requests there are stripped too.
  const visit = (items) => (items || []).forEach((child) => {
    if (child.type !== 'folder') {
      strip(child);
      strip(child.draft);
      return;
    }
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
    if (isCredentialHeaderName(name)) variableNamesIn(value).forEach((variable) => names.add(variable));
  }
  return [...names];
};

/**
 * The final URL of a `no-auth` probe without the credentials a URL can carry: user and password, and query
 * parameters whose names look like a credential (`?api_key=`, `?access_token=`).
 */
const withoutUrlCredentials = (url) => {
  const stripped = new URL(url.href);
  stripped.username = '';
  stripped.password = '';
  for (const name of [...stripped.searchParams.keys()]) {
    if (looksLikeCredentialName(name)) stripped.searchParams.delete(name);
  }
  return stripped;
};

/**
 * The variables for an `other-environment` probe: the current environment's, with the credential variables
 * taken from the other one, and with them every variable their values use (`authHeader` = `Bearer
 * {{accessToken}}`), so no part of the current user's credential is left. Returns an error code when the
 * probe could not differ from a normal send.
 */
const otherEnvironmentVariables = ({ credentialNames, envVars, otherEnvVars, runtimeVariables, requestVariableNames }) => {
  if (!credentialNames.length) return { error: 'no-credential-variables' };
  const shadowed = credentialNames.filter((name) => requestVariableNames.has(name));
  if (shadowed.length) return { error: 'credentials-not-in-environment', names: shadowed };

  const has = (name) => Object.prototype.hasOwnProperty.call(otherEnvVars, name);
  const swapped = new Set();
  const missing = new Set();
  const take = (name) => {
    if (swapped.has(name) || missing.has(name)) return;
    if (!has(name)) {
      missing.add(name);
      return;
    }
    swapped.add(name);
    variableNamesIn(otherEnvVars[name]).forEach(take);
  };
  credentialNames.forEach(take);
  if (missing.size) return { error: 'credentials-missing-in-other-environment', names: [...missing] };

  const merged = { ...envVars };
  const runtime = { ...runtimeVariables };
  for (const name of swapped) {
    merged[name] = otherEnvVars[name];
    // A runtime variable would win over the environment and send the current user's credential.
    delete runtime[name];
  }
  return { envVars: merged, runtimeVariables: runtime, credentialNames: [...swapped] };
};

module.exports = {
  changesData,
  isLocalHostname,
  requestOf,
  withoutAuthentication,
  withoutUrlCredentials,
  credentialVariableNames,
  otherEnvironmentVariables
};
