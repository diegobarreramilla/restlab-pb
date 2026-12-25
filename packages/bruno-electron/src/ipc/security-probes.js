const { ipcMain } = require('electron');
const { cloneDeep } = require('lodash');
const { prepareRequest } = require('./network/prepare-request');
const { configureRequest, finishRequestForSending } = require('./network');
const { getEnvVars } = require('../utils/collection');
const { getProcessEnvVars } = require('../store/process-env');
const { createSecurityProbeHostsStore } = require('../store/security-probe-hosts');
const { t } = require('../i18n');
const {
  changesData,
  isLocalHostname,
  requestOf,
  withoutAuthentication,
  withoutUrlCredentials,
  credentialVariableNames,
  otherEnvironmentVariables
} = require('../services/security-probes');

const MODES = new Set(['no-auth', 'other-environment']);
const REQUEST_TYPES = new Set(['http-request', 'graphql-request']);
// Probes are sent one at a time, at most one per interval, so a click can never become a burst.
const MIN_INTERVAL_MS = 1000;
// Enough to tell an empty answer from one with data; the body itself is never returned.
const MAX_BODY_BYTES = 1024 * 1024;

// The request's own timeout is often 0 (none); a probe always has one, so it can never hold the queue.
const PROBE_TIMEOUT_MS = 30 * 1000;

// The size of the body, read until it ends, reaches the cap, or the probe is aborted.
const bodySize = (stream, signal) => new Promise((resolve) => {
  if (!stream || typeof stream.on !== 'function') return resolve(Buffer.isBuffer(stream) ? stream.length : 0);
  let size = 0;
  const stop = () => {
    stream.destroy();
    resolve(size);
  };
  if (signal.aborted) return stop();
  signal.addEventListener('abort', stop, { once: true });
  stream.on('data', (chunk) => {
    size += chunk.length;
    if (size >= MAX_BODY_BYTES) stop();
  });
  stream.on('end', () => resolve(size));
  stream.on('error', () => resolve(size));
  stream.on('close', () => resolve(size));
});

const isDeclared = (declaredHosts, url) => declaredHosts.some((host) => host === url.host || host === url.hostname);

/**
 * Sends a probe. Nothing of the user's session changes: no script runs, the cookie jar is neither read nor
 * written, no OAuth2 token is fetched or stored, and no event reaches the request's own pane. The answer is
 * the status and the size of the body, never the body, and for `other-environment` the names of the
 * variables taken from the other environment.
 */
const createSecurityProbeHandlers = ({
  hostsStore,
  prepare = prepareRequest,
  configure = configureRequest,
  finish = finishRequestForSending,
  processEnvVarsOf = getProcessEnvVars,
  now = Date.now,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  timeoutMs = PROBE_TIMEOUT_MS
}) => {
  let queue = Promise.resolve();
  let lastSentAt = 0;

  const send = async ({ mode, item, collection, environment, otherEnvironment, runtimeVariables = {}, allowDataChange = false }) => {
    if (!MODES.has(mode)) throw new Error('invalid-mode');
    if (!item || !REQUEST_TYPES.has(item.type) || !requestOf(item)) throw new Error('invalid-request');
    if (!collection || typeof collection.uid !== 'string' || typeof collection.pathname !== 'string') throw new Error('invalid-collection');
    if (changesData(requestOf(item).method) && allowDataChange !== true) return { error: 'data-change-not-confirmed' };

    let envVars = getEnvVars(environment || {});
    let probeRuntimeVariables = { ...runtimeVariables };
    let probe = { item: cloneDeep(item), collection: cloneDeep(collection) };
    let credentialNames = [];
    if (mode === 'no-auth') probe = withoutAuthentication(item, collection);

    const request = await prepare(probe.item, probe.collection, new AbortController());

    if (mode === 'other-environment') {
      if (!otherEnvironment) throw new Error('invalid-environment');
      const auth = requestOf(probe.item).auth;
      if (auth?.mode === 'oauth2') return { error: 'oauth2-not-supported' };
      const requestVariableNames = new Set([request.collectionVariables, request.folderVariables, request.requestVariables].flatMap((vars) => Object.keys(vars || {})));
      credentialNames = credentialVariableNames(auth, request.headers);
      const merged = otherEnvironmentVariables({
        credentialNames,
        envVars,
        otherEnvVars: getEnvVars(otherEnvironment),
        runtimeVariables: probeRuntimeVariables,
        requestVariableNames
      });
      if (merged.error) return { error: merged.error, names: merged.names };
      ({ envVars, runtimeVariables: probeRuntimeVariables, credentialNames } = merged);
    }

    const processEnvVars = processEnvVarsOf(collection.uid);
    finish(request, { envVars, runtimeVariables: probeRuntimeVariables, processEnvVars, promptVariables: probe.collection.promptVariables || {}, collectionPath: collection.pathname });

    let url;
    try {
      url = new URL(request.url);
    } catch (error) {
      return { error: 'invalid-url' };
    }
    if (mode === 'no-auth') {
      url = withoutUrlCredentials(url);
      request.url = url.href;
      // `{{$oauth2.…}}` in any value would otherwise resolve to a stored token.
      request.oauth2CredentialVariables = {};
    }
    if (!isLocalHostname(url.hostname) && !isDeclared(hostsStore.list(collection.pathname), url)) {
      return { error: 'host-not-declared', host: url.host };
    }

    // A redirect is answered as it is, so the probe never reaches a host the check above did not see.
    request.settings = { ...request.settings, followRedirects: false };
    const axiosInstance = await configure(
      collection.uid,
      probe.collection,
      request,
      envVars,
      probeRuntimeVariables,
      processEnvVars,
      collection.pathname,
      probe.collection.globalEnvironmentVariables,
      // A client certificate is the current user's credential too.
      { useCookieJar: false, useClientCertificates: false }
    );
    if (mode === 'no-auth') {
      for (const name of Object.keys(request.headers)) {
        if (name.toLowerCase() === 'cookie' || name.toLowerCase() === 'authorization') delete request.headers[name];
      }
    }
    request.responseType = 'stream';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    request.signal = controller.signal;

    try {
      let response;
      try {
        response = await axiosInstance(request);
      } catch (error) {
        if (controller.signal.aborted) return { error: 'timed-out' };
        if (!error?.response) return { error: 'request-failed', message: String(error?.code || error?.message || error) };
        response = error.response;
      }
      return {
        status: response.status,
        statusText: response.statusText,
        size: await bodySize(response.data, controller.signal),
        host: url.host,
        credentialNames
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const run = (params = {}) => {
    const result = queue.then(async () => {
      const gap = MIN_INTERVAL_MS - (now() - lastSentAt);
      if (gap > 0) await wait(gap);
      lastSentAt = now();
      return send(params);
    });
    queue = result.catch(() => {});
    return result;
  };

  return {
    run,
    declareHost: ({ collectionPath, host } = {}) => {
      if (typeof collectionPath !== 'string' || !collectionPath) throw new Error(t('ERRORS.A_COLLECTION_PATH_IS_REQUIRED'));
      return hostsStore.add(collectionPath, host);
    }
  };
};

const registerSecurityProbesIpc = () => {
  const handlers = createSecurityProbeHandlers({ hostsStore: createSecurityProbeHostsStore() });
  ipcMain.handle('renderer:security-probe:run', (event, params) => handlers.run(params));
  ipcMain.handle('renderer:security-probe:declare-host', (event, params) => handlers.declareHost(params));
};

module.exports = registerSecurityProbesIpc;
module.exports.createSecurityProbeHandlers = createSecurityProbeHandlers;
