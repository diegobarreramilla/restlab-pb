import { utils } from '@routejay/common';

const { extractMockRoutePath } = utils;

const normalizeResponse = (response) => ({
  status: Number(response?.status) || 200,
  statusText: response?.statusText || '',
  headers: (response?.headers || [])
    .filter((header) => header.enabled !== false && header.name)
    .map((header) => ({ name: header.name, value: header.value })),
  body: {
    type: response?.body?.type || 'text',
    content: response?.body?.content || ''
  }
});

/** Groups simulated responses by «METHOD /path», in the order they have in the file. */
const buildRouteMap = (responses = []) => {
  const routeMap = new Map();

  for (const mockResponse of responses) {
    const method = (mockResponse.request?.method || 'GET').toUpperCase();
    const routePath = extractMockRoutePath(mockResponse.request?.url);

    if (!routePath) {
      continue;
    }

    const routeKey = `${method} ${routePath}`;

    if (!routeMap.has(routeKey)) {
      routeMap.set(routeKey, []);
    }

    routeMap.get(routeKey).push({
      responseUid: mockResponse.uid,
      responseName: mockResponse.name || 'Mock Response',
      sourceFile: 'mock-response',
      rules: mockResponse.rules || { operator: 'AND', conditions: [] },
      response: normalizeResponse(mockResponse.response)
    });
  }

  return routeMap;
};

const countRouteResponses = (routeMap) => {
  let count = 0;
  for (const responses of routeMap.values()) {
    count += responses.length;
  }
  return count;
};

const splitRouteKey = (routeKey) => {
  const separator = routeKey.indexOf(' ');
  return { method: routeKey.slice(0, separator), path: routeKey.slice(separator + 1) };
};

// `:id` takes any value; `v:version` takes any value that starts with `v`.
const segmentMatches = (routeSegment, requestSegment) => {
  const colon = routeSegment.indexOf(':');
  if (colon === -1 || routeSegment === requestSegment) {
    return routeSegment === requestSegment;
  }
  return requestSegment.length > colon && requestSegment.startsWith(routeSegment.slice(0, colon));
};

const findInMethod = (routeMap, method, requestPath) => {
  const exact = routeMap.get(`${method} ${requestPath}`);
  if (exact) {
    return exact;
  }

  const requestSegments = requestPath.split('/');

  for (const [routeKey, responses] of routeMap) {
    const route = splitRouteKey(routeKey);
    if (route.method !== method) continue;

    const routeSegments = route.path.split('/');
    if (routeSegments.length !== requestSegments.length) continue;

    if (routeSegments.every((segment, index) => segmentMatches(segment, requestSegments[index]))) {
      return responses;
    }
  }

  return null;
};

/** The responses of the route a request belongs to, or null. `HEAD` is answered by the `GET` of the same path. */
const findRouteResponses = (routeMap, method, requestPath) => (
  findInMethod(routeMap, method, requestPath)
  || (method === 'HEAD' ? findInMethod(routeMap, 'GET', requestPath) : null)
);

export { buildRouteMap, countRouteResponses, findRouteResponses, splitRouteKey };
