/**
 * The axios options a script in Safe Mode may set. Axios takes others that leave the network and reach this
 * machine: `socketPath` opens a local socket, and the Docker one gives control of the computer. A list of what
 * is allowed also keeps out the options a later version of axios adds.
 */
const ALLOWED_OPTIONS = new Set([
  'url', 'method', 'baseURL', 'allowAbsoluteUrls', 'headers', 'params', 'paramsSerializer', 'data', 'auth', 'proxy',
  'timeout', 'timeoutErrorMessage', 'transitional', 'withCredentials', 'withXSRFToken', 'xsrfCookieName', 'xsrfHeaderName',
  'responseType', 'responseEncoding', 'validateStatus', 'maxRedirects', 'maxContentLength', 'maxBodyLength', 'maxRate',
  'decompress', 'insecureHTTPParser', 'formSerializer', 'formDataHeaderPolicy', 'family', 'httpVersion', 'sensitiveHeaders'
]);

/** The options of a request made by a script in Safe Mode, without those that could leave the network. */
const toSafeRequestConfig = (config) => {
  if (!config || typeof config !== 'object' || Array.isArray(config)) return config;
  if (config.socketPath) {
    throw new Error('socketPath is not available in Safe Mode. Use Developer Mode to send requests to a local socket.');
  }
  return Object.fromEntries(Object.entries(config).filter(([name]) => ALLOWED_OPTIONS.has(name)));
};

module.exports = { toSafeRequestConfig };
