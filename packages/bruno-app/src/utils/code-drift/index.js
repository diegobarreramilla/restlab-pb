import { findDrift } from '@usebruno/common';
import { basePathOf, buildRoutes } from 'utils/openapi-routes';

/**
 * Where the requests of a collection and the routes of its linked project no longer agree. `project` is
 * what the main process read from the project folder (`useProjectRoutes`); without routes there is nothing
 * to compare, so nothing is reported. A description whose server has a path (`http://localhost:3000/api/v1`)
 * gives routes below it, so that path goes in front of each one.
 */
export const findCodeDrift = (project, items) => {
  if (!project?.spec) return [];
  const routes = buildRoutes(project.spec).map(({ method, path, baseUrl, location, startUnknown }) => {
    const prefix = basePathOf(baseUrl);
    return {
      method,
      path: prefix.length ? `/${prefix.join('/')}${path}` : path,
      ...(location ? { location } : {}),
      ...(startUnknown ? { startUnknown } : {})
    };
  });
  return findDrift(routes, items);
};

/**
 * What the comparison reads of a collection tree: its folders and the saved method and URL of each request.
 * Responses, drafts and everything else change often and say nothing about the routes.
 */
export const savedRequestsOf = (items) => (items || []).map((item) => {
  if (item?.type === 'folder') return { type: 'folder', name: item.name, items: savedRequestsOf(item.items) };
  if (item?.type !== 'http-request' || item.isTransient) return null;
  return { uid: item.uid, name: item.name, type: item.type, request: { method: item.request?.method, url: item.request?.url } };
}).filter(Boolean);
