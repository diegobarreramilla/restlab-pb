const { countRouteResponses } = require('@routejay/io');
const { listMockResponses } = require('./mock-server-store');

/**
 * The stored responses of a server. A missing file (deleted or not yet created) yields none rather than
 * failing status/refresh calls that race a deletion. Any other failure (malformed yaml, unreadable file)
 * propagates so a refresh never silently wipes a running server's routes.
 */
const readMockResponses = ({ mockServerUid, workspacePath }) => {
  try {
    return listMockResponses({ mockServerUid, workspacePath });
  } catch (err) {
    if (err.code !== 'MOCK_SERVER_NOT_FOUND') {
      throw err;
    }

    console.warn(`[MockServer] Could not load mock responses for ${mockServerUid}: ${err.message}`);
    return [];
  }
};

const countsOf = (routeMap) => ({ routeCount: routeMap.size, exampleCount: countRouteResponses(routeMap) });

module.exports = { readMockResponses, countsOf };
