const { shell } = require('electron');
const {
  registerOauth2AuthorizationRequest,
  rejectOauth2AuthorizationRequest,
  isOauth2AuthorizationRequestInProgress,
  handleOauth2ProtocolUrl
} = require('../../utils/oauth2-protocol-handler');
const { parseLoopbackCallbackUrl, startOauth2LoopbackServer } = require('../../utils/oauth2-loopback-server');
const { t } = require('../../i18n');

const isWebUrl = (url) => {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

const authorizeUserInSystemBrowser = ({ authorizeUrl, callbackUrl, grantType = 'authorization_code', expectedState = null }) => {
  return new Promise((resolve, reject) => {
    // Replace callback URL in authorization URL
    const authorizationUrlObj = new URL(authorizeUrl);
    authorizationUrlObj.searchParams.set('redirect_uri', callbackUrl);
    const modifiedAuthorizeUrl = authorizationUrlObj.toString();

    // Set timeout for the request (5 minutes)
    const timeout = setTimeout(() => {
      rejectOauth2AuthorizationRequest(new Error('Authorization timeout'));
    }, 5 * 60 * 1000);

    // Wrap resolve/reject to clear timeout and add debugInfo
    const debugInfo = {
      data: []
    };

    const authorizationRequest = {
      request: {
        url: modifiedAuthorizeUrl,
        method: 'GET',
        headers: {},
        error: null
      },
      response: {
        headers: {},
        status: null,
        statusText: null,
        error: null
      },
      fromCache: false,
      completed: false
    };

    debugInfo.data.push(authorizationRequest);

    let loopbackServer = null;
    const closeLoopbackServer = () => {
      if (loopbackServer) {
        loopbackServer.close();
        loopbackServer = null;
      }
    };

    const wrappedResolve = (value) => {
      clearTimeout(timeout);
      closeLoopbackServer();
      if (grantType === 'implicit') {
        resolve({ implicitTokens: value, debugInfo });
      } else {
        resolve({ authorizationCode: value, debugInfo });
      }
    };

    const wrappedReject = (error) => {
      clearTimeout(timeout);
      closeLoopbackServer();
      reject(error);
    };

    registerOauth2AuthorizationRequest(wrappedResolve, wrappedReject, debugInfo, expectedState);

    const openSystemBrowser = () => {
      // The authorization URL comes from the collection; only a web address may reach the system's opener.
      if (!isWebUrl(modifiedAuthorizeUrl)) {
        rejectOauth2AuthorizationRequest(new Error(t('ERRORS.AUTHORIZATION_URL_NOT_WEB')));
        return;
      }
      shell.openExternal(modifiedAuthorizeUrl).catch((error) => {
        rejectOauth2AuthorizationRequest(error);
      });
    };

    if (!parseLoopbackCallbackUrl(callbackUrl)) {
      openSystemBrowser();
      return;
    }

    // A loopback callback URL is served by the app itself, so the response stays on this machine.
    startOauth2LoopbackServer({ callbackUrl, onCallback: handleOauth2ProtocolUrl })
      .then((server) => {
        // The request may have been cancelled or timed out while the server was starting.
        if (!isOauth2AuthorizationRequestInProgress()) {
          server.close();
          return;
        }
        loopbackServer = server;
        openSystemBrowser();
      })
      .catch((error) => rejectOauth2AuthorizationRequest(error));
  });
};

module.exports = { authorizeUserInSystemBrowser };
