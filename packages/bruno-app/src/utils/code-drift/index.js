import { findDrift } from '@usebruno/common';
import { parseQueryParams } from '@usebruno/common/utils';
import { uuid } from 'utils/common';
import { basePathOf, buildRoutes } from 'utils/openapi-routes';
import { parsePathParams, splitOnFirst } from 'utils/url';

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

/**
 * The method, URL and parameters a request has once a fix (`proposeDriftFix`) is applied to it, over its unsaved
 * changes when it has them. Each parameter keeps its value and description; a path parameter that took a new
 * name brings them along. The preview and the change itself both come from here, so they cannot differ.
 */
export const requestWithFix = (item, fix) => {
  const current = (item.draft || item).request;
  const currentParams = current.params || [];
  const { method, url } = fix;
  if (url === current.url) return { method, url, params: currentParams };

  const [address, query] = splitOnFirst(url, '?');
  let queryParams = currentParams.filter((param) => param.type === 'query');
  if (query !== splitOnFirst(current.url, '?')[1]) {
    const unused = queryParams.filter((param) => param.enabled);
    const fromUrl = parseQueryParams(query).map(({ name, value }) => {
      const at = unused.findIndex((param) => param.name === name);
      const existing = at === -1 ? { uid: uuid() } : unused.splice(at, 1)[0];
      return { ...existing, name, value, type: 'query', enabled: true };
    });
    queryParams = [...fromUrl, ...queryParams.filter((param) => !param.enabled)];
  }

  // A draft may have dropped the parameter; the saved request still knows its value.
  const known = [...currentParams, ...(item.request.params || [])].filter((param) => param.type === 'path');
  const usedUids = new Set();
  const pathParams = parsePathParams(address).map(({ name }) => {
    const from = fix.params.find((param) => param.to === name)?.from || name;
    const existing = known.find((param) => param.name === from);
    const uid = existing && !usedUids.has(existing.uid) ? existing.uid : uuid();
    usedUids.add(uid);
    return { value: '', ...existing, uid, name, type: 'path', enabled: true };
  });
  return { method, url, params: [...queryParams, ...pathParams] };
};
