import cloneDeep from 'lodash/cloneDeep';
import { isCredentialHeaderName, isDataChangingMethod, looksLikeCredentialName } from '@usebruno/common';
import { resolveEnvironmentInheritance } from '@usebruno/common/utils';
import i18n from 'src/i18n';
import { findEnvironmentInCollection, getGlobalEnvironmentVariables, getTreePathFromCollectionToItem } from 'utils/collections';
import { cloneForSending } from 'utils/collections/clone-for-sending';
import { uuid } from 'utils/common';

export const SECURITY_FOLDER_NAME = 'Security';

const REFUSED_ASSERTION = 'in 401, 403';
const MAX_BASE_NAME_LENGTH = 150;

const requestOf = (item) => item.draft?.request || item.request;

/** The request's method, upper-cased, as the probe dialog shows it. */
export const requestMethod = (item) => String(requestOf(item)?.method || '').toUpperCase();

export const changesData = (item) => isDataChangingMethod(requestMethod(item));

const isCredentialHeader = (header) => isCredentialHeaderName(header?.name);

const isEnabled = (entry) => entry.enabled !== false;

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
  const collectionCopy = cloneForSending(collection);
  collectionCopy.globalEnvironmentVariables = getGlobalEnvironmentVariables(globalEnvironments);
  return {
    mode,
    item: cloneForSending(item),
    collection: collectionCopy,
    environment: resolvedEnvironment(collectionCopy, collectionCopy.activeEnvironmentUid),
    otherEnvironment: mode === 'other-environment' ? resolvedEnvironment(collectionCopy, otherEnvironmentUid) : undefined,
    runtimeVariables: collectionCopy.runtimeVariables,
    allowDataChange
  };
};

const folderRequestOf = (folder) => (folder.draft || folder.root)?.request || {};

// A folder found by name, as the file system finds it: `security` and `Security` are one folder on Windows and macOS.
export const findSecurityFolder = (collection) => (collection.items || []).find((child) => child.type === 'folder' && child.name.toLowerCase() === SECURITY_FOLDER_NAME.toLowerCase());

// Headers that would reach a request saved in the Security folder: the collection's and the folder's own.
const credentialHeadersAddedInSecurityFolder = (collection) => {
  const root = collection.draft?.root || collection.root;
  const folder = findSecurityFolder(collection);
  return [...(root?.request?.headers || []), ...(folder ? folderRequestOf(folder).headers || [] : [])].filter((header) => isEnabled(header) && isCredentialHeader(header));
};

/**
 * What the request takes from the folders above it: their headers and variables, and the auth it inherits
 * when one of them sets it. A request saved in the Security folder no longer sits under them, so these are
 * written into it. The collection's own settings still reach it.
 */
const fromFolders = (collection, item) => {
  const folders = getTreePathFromCollectionToItem(collection, item).filter((node) => node.type === 'folder');
  const headers = [];
  const vars = [];
  let auth = null;
  for (const folder of folders) {
    const request = folderRequestOf(folder);
    headers.push(...(request.headers || []).filter(isEnabled));
    vars.push(...(request.vars?.req || []).filter(isEnabled));
    if (request.auth?.mode && request.auth.mode !== 'inherit') auth = request.auth;
  }
  return { headers, vars, auth };
};

// Entries of `outer` that `inner` does not set again, then `inner`: a request's own header or variable wins.
const mergeByName = (outer, inner, caseInsensitive = false) => {
  const key = (entry) => (caseInsensitive ? String(entry.name).toLowerCase() : entry.name);
  const own = new Set(inner.map(key));
  return [...outer.filter((entry) => !own.has(key(entry))).map((entry) => ({ ...entry, uid: uuid() })), ...inner];
};

const VARIABLE = /\{\{\s*([^{}\s]+)\s*\}\}/g;

const replaceVariables = (text, values) => text.replace(VARIABLE, (match, name) => (Object.prototype.hasOwnProperty.call(values, name) ? values[name] : match));

// Writes in the values of the active environment, so the request keeps asking for the same object whichever
// environment runs it.
const writeInValues = (node, values) => {
  if (typeof node === 'string') return replaceVariables(node, values);
  if (Array.isArray(node)) return node.map((child) => writeInValues(child, values));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([key, child]) => [key, writeInValues(child, values)]));
  return node;
};

/**
 * The values to write in: the active environment's, each with the references to other written-in values
 * resolved (`ordersUrl` = `{{baseUrl}}/orders/42`). Credentials, secrets and anything named like a credential
 * stay variables, so no credential lands in the collection's files.
 */
const writableValues = (resolved, credentialNames) => {
  const values = {};
  for (const variable of [...(resolved?.inheritedVariables || []), ...(resolved?.variables || [])]) {
    if (!variable.enabled || variable.secret || credentialNames.includes(variable.name) || looksLikeCredentialName(variable.name)) {
      delete values[variable.name];
      continue;
    }
    values[variable.name] = String(variable.value ?? '');
  }
  // Every pass resolves one more level; a cycle stops at the limit and keeps its last references.
  for (let pass = 0; pass < 10; pass += 1) {
    let changed = false;
    for (const [name, value] of Object.entries(values)) {
      const next = replaceVariables(value, values);
      if (next !== value) {
        values[name] = next;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return values;
};

// The URL of a `no-auth` copy without the credentials a URL can carry, as the probe sent it.
const withoutUrlCredentials = (request) => {
  request.url = String(request.url || '').replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@?#]*@/i, '$1');
  const credentialParams = new Set((request.params || []).filter((param) => param.type === 'query' && looksLikeCredentialName(param.name)).map((param) => param.name));
  if (!credentialParams.size) return;
  request.params = request.params.filter((param) => !(param.type === 'query' && credentialParams.has(param.name)));
  const [base, query] = request.url.split(/\?(.*)/s);
  if (query === undefined) return;
  const kept = query.split('&').filter((pair) => !credentialParams.has(decodeURIComponent(pair.split('=')[0])));
  request.url = kept.length ? `${base}?${kept.join('&')}` : base;
};

// Status assertions of the original request expect its normal answer; the copy expects a refusal.
const withRefusalAssertion = (assertions = []) => [
  ...assertions.map((assertion) => (assertion.name === 'res.status' ? { ...assertion, enabled: false } : assertion)),
  { uid: uuid(), name: 'res.status', value: REFUSED_ASSERTION, enabled: true }
];

/**
 * The request to save in the Security folder for a probe that found something: the same request, with an
 * assertion that fails until the server refuses it. Returns `{ error }` when a saved copy could not repeat the
 * probe faithfully.
 */
export const buildSecurityProbeRequest = ({ item, collection, mode, otherEnvironmentUid, credentialNames = [] }) => {
  const request = cloneDeep(requestOf(item));
  const environment = findEnvironmentInCollection(collection, collection.activeEnvironmentUid);
  const otherEnvironment = otherEnvironmentUid ? findEnvironmentInCollection(collection, otherEnvironmentUid) : null;
  const inherited = fromFolders(collection, item);

  request.headers = mergeByName(inherited.headers, request.headers || [], true);
  request.vars = { ...request.vars, req: mergeByName(inherited.vars, request.vars?.req || []) };

  if (mode === 'no-auth') {
    if (credentialHeadersAddedInSecurityFolder(collection).length) return { error: 'inherited-credential-headers' };
    request.auth = { mode: 'none' };
    request.headers = request.headers.filter((header) => !isCredentialHeader(header));
    withoutUrlCredentials(request);
  } else {
    if (request.auth?.mode === 'inherit' && inherited.auth) request.auth = cloneDeep(inherited.auth);
    const securityFolder = findSecurityFolder(collection);
    if (request.auth?.mode === 'inherit' && securityFolder && !['inherit', undefined].includes(folderRequestOf(securityFolder).auth?.mode)) {
      return { error: 'security-folder-auth' };
    }
    const values = writableValues(resolvedEnvironment(collection, collection.activeEnvironmentUid), credentialNames);
    request.url = writeInValues(request.url, values);
    request.params = writeInValues(request.params || [], values);
    request.body = writeInValues(request.body, values);
    request.headers = request.headers.map((header) => (isCredentialHeader(header) ? header : writeInValues(header, values)));
    request.vars.req = request.vars.req.map((variable) => (looksLikeCredentialName(variable.name) ? variable : writeInValues(variable, values)));
  }

  request.assertions = withRefusalAssertion(request.assertions);
  request.docs = mode === 'no-auth'
    ? i18n.t('SECURITY_PROBES.SAVED_DOCS_NO_AUTH')
    : i18n.t('SECURITY_PROBES.SAVED_DOCS_OTHER_ENV', { environment: environment?.name, otherEnvironment: otherEnvironment?.name });

  // A file name has room for 255 characters; the suffix and the extension need some of them.
  const baseName = item.name.length > MAX_BASE_NAME_LENGTH ? item.name.slice(0, MAX_BASE_NAME_LENGTH).trimEnd() : item.name;
  const name = mode === 'no-auth'
    ? i18n.t('SECURITY_PROBES.SAVED_NAME_NO_AUTH', { name: baseName })
    : i18n.t('SECURITY_PROBES.SAVED_NAME_OTHER_ENV', { name: baseName, environment: (otherEnvironment?.name || '').slice(0, 60) });
  return { name, request, settings: cloneDeep(item.draft?.settings ?? item.settings) };
};
