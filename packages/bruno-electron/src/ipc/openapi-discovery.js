const { ipcMain } = require('electron');
const { discoverDescription } = require('../services/openapi-discovery');
const { staysOnThisMachine } = require('../app/strict-network');
const { preferencesUtil } = require('../store/preferences');
const { getProcessEnvVars } = require('../store/process-env');
const { getCertsAndProxyConfig } = require('./network/cert-utils');
const { makeAxiosInstance } = require('./network/axios-instance');

const TIMEOUT_MS = 2500;
const MAX_BYTES = 20 * 1024 * 1024;

/**
 * Looks for the OpenAPI description of the server the user typed in the URL bar. It only runs when the
 * user picks "Look for routes on ..." there; nothing calls it in the background.
 */
const registerOpenApiDiscoveryIpc = () => {
  ipcMain.handle('renderer:discover-openapi-spec', async (event, { baseUrl, collectionUid, collectionPath } = {}) => {
    const strict = preferencesUtil.isStrictNetworkEnabled();
    if (strict && !staysOnThisMachine(baseUrl)) {
      return { error: 'strict-network' };
    }

    try {
      // Same proxy and certificate settings as the requests the user sends to this server.
      const { proxyMode, proxyConfig, httpsAgentRequestFields, interpolationOptions } = await getCertsAndProxyConfig({
        collectionUid,
        collection: { promptVariables: {} },
        request: {},
        envVars: {},
        runtimeVariables: {},
        processEnvVars: getProcessEnvVars(collectionUid),
        collectionPath,
        globalEnvironmentVariables: {}
      });
      // In strict mode a redirect could lead off this machine, so redirects are not followed: a 3xx counts as
      // "nothing here" for that address.
      const axiosInstance = makeAxiosInstance({ proxyMode, proxyConfig, httpsAgentRequestFields, interpolationOptions, followRedirects: !strict });

      const fetchText = async (url) => {
        try {
          const response = await axiosInstance.get(url, {
            headers: { Accept: 'application/json, application/yaml;q=0.9, */*;q=0.5' },
            timeout: TIMEOUT_MS,
            maxContentLength: MAX_BYTES,
            responseType: 'text',
            transformResponse: [(data) => data],
            validateStatus: () => true
          });
          return { status: response.status, body: typeof response.data === 'string' ? response.data : '' };
        } catch (error) {
          if (strict && error.response) return { status: error.response.status, body: '' };
          throw error;
        }
      };

      return await discoverDescription({ baseUrl, fetchText });
    } catch (error) {
      return { error: 'unreachable' };
    }
  });
};

module.exports = registerOpenApiDiscoveryIpc;
